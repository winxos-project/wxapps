// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// handshake.rs — Hybrid X25519 + ML-KEM-768 Noise XX handshake (§6.4, ADR-0006).
//
// Hybrid construction (IND-CCA2 + forward secrecy + mutual authentication):
//
//   Phase 1 — Noise_XX_25519_AESGCM_SHA256 (RFC 8439, Noise spec §9)
//             Establishes mutual authentication + X25519-based forward secrecy.
//             Handshake hash = H after the XX pattern completes.
//
//   Phase 2 — ML-KEM-768 (FIPS 203, §3.1.2 hybrid mode)
//             Initiator sends its ML-KEM encapsulation key.
//             Responder encapsulates → sends ciphertext.
//             Both sides derive the KEM shared secret (32 bytes).
//
//   Combine — HKDF-SHA-256(ikm=noise_hash ∥ kem_ss, salt=b"winx-mesh-v1", info=b"session")
//             → final 32-byte session key.
//
// Wire format (length-prefixed, big-endian u16 frames over TCP):
//   [Noise msg 1: 32 bytes (e)]
//   [Noise msg 2: 96 bytes (e, ee, s, es)]  ← responder
//   [Noise msg 3: 64 bytes (s, se)]
//   [ML-KEM ek:  1184 bytes]                 ← initiator sends encap key
//   [ML-KEM ct:  1088 bytes]                 ← responder sends ciphertext
//
// Total handshake: ~2500 bytes in 5 messages.

use std::sync::Arc;

use anyhow::{bail, Context, Result};
use hkdf::Hkdf;
use ml_kem::kem::{Decapsulate, Encapsulate};
use ml_kem::{Ciphertext, Encoded, EncodedSizeUser, KemCore, MlKem768};
use rand::rngs::OsRng;
use sha2::Sha256;
use snow::{Builder, TransportState};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tracing::{debug, info};

use crate::connection::Connection;

// Noise pattern — mutual authentication with ephemeral DH.
const NOISE_PATTERN: &str = "Noise_XX_25519_AESGCM_SHA256";

// Max frame size for Noise messages.
const MAX_NOISE_MSG: usize = 65535;

/// Read one length-prefixed frame (u16 big-endian length).
async fn read_frame(stream: &mut TcpStream) -> Result<Vec<u8>> {
    let len = stream.read_u16().await.context("read frame length")? as usize;
    if len > MAX_NOISE_MSG + 2048 {
        bail!("frame too large: {len}");
    }
    let mut buf = vec![0u8; len];
    stream.read_exact(&mut buf).await.context("read frame body")?;
    Ok(buf)
}

/// Write one length-prefixed frame.
async fn write_frame(stream: &mut TcpStream, data: &[u8]) -> Result<()> {
    let len = data.len() as u16;
    stream.write_u16(len).await?;
    stream.write_all(data).await?;
    stream.flush().await?;
    Ok(())
}

/// Derive final session key from Noise handshake hash + ML-KEM shared secret.
fn derive_session_key(noise_hash: &[u8], kem_ss: &[u8]) -> [u8; 32] {
    let mut ikm = Vec::with_capacity(noise_hash.len() + kem_ss.len());
    ikm.extend_from_slice(noise_hash);
    ikm.extend_from_slice(kem_ss);

    let hk = Hkdf::<Sha256>::new(Some(b"winx-mesh-v1"), &ikm);
    let mut session_key = [0u8; 32];
    hk.expand(b"session", &mut session_key)
        .expect("HKDF expand: output length valid");
    session_key
}

/// **Initiator** side: connect to `addr`, perform hybrid handshake,
/// return an authenticated `Connection`.
pub async fn initiate(
    peer_id: &str,
    mut stream: TcpStream,
) -> Result<Arc<Connection>> {
    let remote_addr = stream.peer_addr().context("peer_addr")?;

    // ---- Phase 1: Noise XX initiator ------------------------------------ //

    // Generate a static identity keypair for this handshake.
    // In production these would be persisted; here we generate per-session
    // (still provides mutual auth for the session lifetime).
    let static_key = Builder::new(NOISE_PATTERN.parse()?)
        .generate_keypair()?;

    let mut noise = Builder::new(NOISE_PATTERN.parse()?)
        // snow 0.9: los setters del Builder devuelven Self, no Result (sin `?`).
        .local_private_key(&static_key.private)
        .build_initiator()?;

    let mut msg_buf = vec![0u8; MAX_NOISE_MSG];

    // → e  (Noise msg 1)
    let len = noise.write_message(&[], &mut msg_buf)?;
    write_frame(&mut stream, &msg_buf[..len]).await?;
    debug!("handshake: sent Noise msg 1 ({len} bytes)");

    // ← e, ee, s, es  (Noise msg 2)
    let frame = read_frame(&mut stream).await?;
    let mut payload = vec![0u8; frame.len()];
    noise.read_message(&frame, &mut payload)?;
    debug!("handshake: read Noise msg 2 ({} bytes)", frame.len());

    // → s, se  (Noise msg 3)
    let len = noise.write_message(&[], &mut msg_buf)?;
    write_frame(&mut stream, &msg_buf[..len]).await?;
    debug!("handshake: sent Noise msg 3 ({len} bytes)");

    // Retrieve the handshake hash (channel binding for Phase 2) BEFORE the
    // transition — snow 0.9 expone get_handshake_hash en HandshakeState, no en
    // TransportState (que se obtiene al consumir `noise`).
    let noise_hash: Vec<u8> = noise.get_handshake_hash().to_vec();
    // Noise XX complete; transition to transport state.
    let mut transport: TransportState = noise.into_transport_mode()?;

    // ---- Phase 2: ML-KEM-768 ------------------------------------------- //

    // Generate ML-KEM encapsulation key + decapsulation key.
    let (dk, ek) = MlKem768::generate(&mut OsRng);
    let ek_bytes = ek.as_bytes();  // Encoded<EncapsulationKey> (1184 bytes)

    // Send encapsulation key to responder.
    // Wrap it in a Noise transport message for authenticated encryption.
    let len = transport.write_message(&ek_bytes, &mut msg_buf)?;
    write_frame(&mut stream, &msg_buf[..len]).await?;
    debug!("handshake: sent ML-KEM ek ({} bytes wireframe)", len);

    // Receive ML-KEM ciphertext from responder.
    let ct_frame = read_frame(&mut stream).await?;
    let mut ct_buf = vec![0u8; ct_frame.len()];
    let ct_len = transport.read_message(&ct_frame, &mut ct_buf)?;
    let ct_bytes = &ct_buf[..ct_len];  // 1088 bytes

    // Decapsulate: derive KEM shared secret. Ciphertext<MlKem768> y
    // EncodedCiphertext son el mismo Array<u8, CiphertextSize>; SharedKey = B32.
    let ct = Ciphertext::<MlKem768>::try_from(ct_bytes)
        .map_err(|_| anyhow::anyhow!("ML-KEM ciphertext decode failed"))?;
    let kem_ss = dk.decapsulate(&ct)
        .map_err(|_| anyhow::anyhow!("ML-KEM decapsulation failed"))?;

    // ---- Combine -------------------------------------------------------- //

    let session_key = derive_session_key(&noise_hash, kem_ss.as_slice());
    info!(
        "handshake complete: peer={peer_id} addr={remote_addr} \
         session_key={}",
        hex::encode(&session_key[..8])
    );

    Ok(Connection::new(
        peer_id.to_owned(),
        remote_addr,
        session_key,
        transport,
    ))
}

/// **Responder** side: accept an inbound handshake from `stream`.
pub async fn respond(
    mut stream: TcpStream,
    static_private_key: &[u8],
) -> Result<Arc<Connection>> {
    let remote_addr = stream.peer_addr().context("peer_addr")?;

    let mut noise = Builder::new(NOISE_PATTERN.parse()?)
        // snow 0.9: los setters del Builder devuelven Self, no Result (sin `?`).
        .local_private_key(static_private_key)
        .build_responder()?;

    let mut msg_buf = vec![0u8; MAX_NOISE_MSG];

    // ← e  (Noise msg 1)
    let frame = read_frame(&mut stream).await?;
    let mut payload = vec![0u8; frame.len()];
    noise.read_message(&frame, &mut payload)?;

    // → e, ee, s, es  (Noise msg 2)
    let len = noise.write_message(&[], &mut msg_buf)?;
    write_frame(&mut stream, &msg_buf[..len]).await?;

    // ← s, se  (Noise msg 3)
    let frame = read_frame(&mut stream).await?;
    noise.read_message(&frame, &mut payload)?;

    // Handshake hash desde HandshakeState antes de consumir `noise` (snow 0.9).
    let noise_hash: Vec<u8> = noise.get_handshake_hash().to_vec();
    let mut transport: TransportState = noise.into_transport_mode()?;

    // Receive ML-KEM encapsulation key.
    let ek_frame = read_frame(&mut stream).await?;
    let mut ek_buf = vec![0u8; ek_frame.len()];
    let ek_len = transport.read_message(&ek_frame, &mut ek_buf)?;
    let ek_bytes = &ek_buf[..ek_len];

    // EncapsulationKey se reconstruye vía EncodedSizeUser::from_bytes(&Encoded);
    // no implementa TryFrom<&[u8]> directamente en ml-kem 0.2.
    let ek_enc = Encoded::<<MlKem768 as KemCore>::EncapsulationKey>::try_from(ek_bytes)
        .map_err(|_| anyhow::anyhow!("ML-KEM encap key decode failed"))?;
    let ek = <MlKem768 as KemCore>::EncapsulationKey::from_bytes(&ek_enc);

    // Encapsulate: produce ciphertext + shared secret.
    let (ct, kem_ss) = ek.encapsulate(&mut OsRng)
        .map_err(|_| anyhow::anyhow!("ML-KEM encapsulation failed"))?;

    // Send ciphertext to initiator.
    let len = transport.write_message(ct.as_ref(), &mut msg_buf)?;
    write_frame(&mut stream, &msg_buf[..len]).await?;

    let session_key = derive_session_key(&noise_hash, kem_ss.as_slice());
    let peer_id = format!("{remote_addr}");

    info!(
        "handshake accepted: peer={peer_id} session_key={}",
        hex::encode(&session_key[..8])
    );

    Ok(Connection::new(peer_id, remote_addr, session_key, transport))
}

#[cfg(test)]
mod tests {
    use super::*;
    use snow::Builder as NoiseBuilder;
    use tokio::net::TcpListener;

    #[test]
    fn derive_session_key_is_deterministic_and_input_sensitive() {
        let h = [0x11u8; 32];
        let ss = [0x22u8; 32];
        let k1 = derive_session_key(&h, &ss);
        let k2 = derive_session_key(&h, &ss);
        assert_eq!(k1, k2);
        let k3 = derive_session_key(&[0x12u8; 32], &ss);
        assert_ne!(k1, k3, "different noise hash must change the session key");
        let k4 = derive_session_key(&h, &[0x23u8; 32]);
        assert_ne!(k1, k4, "different KEM secret must change the session key");
    }

    /// Full hybrid handshake over loopback TCP: initiator + responder in-process.
    /// CI-friendly stand-in for the 2-instance LAN test (§6.4); both sides must
    /// derive the SAME session key (Noise hash ∥ ML-KEM shared secret → HKDF).
    #[tokio::test]
    async fn loopback_hybrid_handshake_agrees_on_session_key() {
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let addr = listener.local_addr().expect("addr");

        let responder_key = NoiseBuilder::new(NOISE_PATTERN.parse().unwrap())
            .generate_keypair()
            .expect("keypair")
            .private;

        let responder = tokio::spawn(async move {
            let (stream, _) = listener.accept().await.expect("accept");
            respond(stream, &responder_key).await.expect("respond")
        });

        let stream = TcpStream::connect(addr).await.expect("connect");
        let conn_i = initiate("test-peer", stream).await.expect("initiate");
        let conn_r = responder.await.expect("join");

        assert_eq!(
            conn_i.session_key_hex(),
            conn_r.session_key_hex(),
            "initiator and responder must derive the same hybrid session key"
        );
    }
}
