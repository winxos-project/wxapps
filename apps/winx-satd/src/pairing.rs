// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Aprovisionamiento y emparejamiento fuera de banda (OOB) — ADR-0100 §3.
//
// Reutiliza el patrón del ADR-0070: el host muestra un **código corto / QR**; el usuario
// lo confirma en el dispositivo (o viceversa en el AP/serial de setup). El emparejamiento
// establece confianza mutua y añade el satélite a la [`TrustStore`]. **Sin directorio
// central, sin cuenta, sin nube** (ADR-0003).
//
// Flujo:
//   1. host: `PairingSession::begin(pubkey_host)` → muestra `code` (QR) + `nonce`.
//   2. sat:  presenta su `pubkey_sat` + prueba de posesión (firma del `nonce`) + el `code`.
//   3. host: `PairingSession::complete(...)` verifica code + firma (seam) → `TrustedDevice`.

use crate::crypto::{hex, sha256, SignatureVerifier};
use crate::identity::{device_id_from_pubkey, device_id_hex, TrustedDevice};

/// Longitud del código OOB legible (dígitos). 6 → 1e6 combinaciones; expira pronto.
pub const CODE_DIGITS: usize = 6;

/// Ventana de validez del emparejamiento (segundos). Corta: es interacción humana.
pub const PAIRING_TTL_SECS: u64 = 120;

/// Error de emparejamiento.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PairError {
    /// El código introducido no coincide.
    CodeMismatch,
    /// La sesión de emparejamiento expiró.
    Expired,
    /// La prueba de posesión (firma del nonce) no verifica.
    BadProof,
}

impl std::fmt::Display for PairError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            PairError::CodeMismatch => write!(f, "código de emparejamiento incorrecto"),
            PairError::Expired => write!(f, "emparejamiento expirado"),
            PairError::BadProof => write!(f, "prueba de posesión inválida (firma del nonce)"),
        }
    }
}

impl std::error::Error for PairError {}

/// Sesión de emparejamiento en curso (lado host).
#[derive(Debug, Clone)]
pub struct PairingSession {
    /// Código OOB a mostrar (QR/dígitos).
    pub code: String,
    /// Nonce que el satélite debe firmar (prueba de posesión de su clave privada).
    pub nonce: [u8; 16],
    /// Momento de inicio (epoch secs).
    started_at: u64,
}

impl PairingSession {
    /// Inicia un emparejamiento. `now` = epoch secs; `seed` = entropía (p. ej.
    /// `/dev/urandom`), inyectada para test determinista.
    pub fn begin(host_pubkey: &[u8], now: u64, seed: &[u8]) -> Self {
        // Código derivado de host_pubkey ‖ now ‖ seed (no reversible, no reutilizable).
        let mut m = Vec::new();
        m.extend_from_slice(host_pubkey);
        m.extend_from_slice(&now.to_le_bytes());
        m.extend_from_slice(seed);
        let h = sha256(&m);
        let num = u32::from_be_bytes([h[0], h[1], h[2], h[3]]) % 10u32.pow(CODE_DIGITS as u32);
        let code = format!("{num:0width$}", width = CODE_DIGITS);
        let mut nonce = [0u8; 16];
        nonce.copy_from_slice(&sha256(&h)[..16]);
        Self { code, nonce, started_at: now }
    }

    /// El QR/enlace OOB que se muestra al usuario (esquema `wxsat-pair:`).
    pub fn qr_payload(&self) -> String {
        format!("wxsat-pair:{}?n={}", self.code, hex(&self.nonce))
    }

    /// Completa el emparejamiento: valida el `code` presentado por el dispositivo, la
    /// vigencia y la **prueba de posesión** (firma del `nonce` con la clave privada del
    /// satélite, verificada con `sat_pubkey`). Devuelve el [`TrustedDevice`] a añadir.
    #[allow(clippy::too_many_arguments)]
    pub fn complete(
        &self,
        presented_code: &str,
        sat_pubkey: &[u8],
        proof_sig: &[u8],
        name: &str,
        now: u64,
        verifier: &dyn SignatureVerifier,
    ) -> Result<TrustedDevice, PairError> {
        if now.saturating_sub(self.started_at) > PAIRING_TTL_SECS {
            return Err(PairError::Expired);
        }
        if !ct_eq(presented_code.as_bytes(), self.code.as_bytes()) {
            return Err(PairError::CodeMismatch);
        }
        // Prueba de posesión: el satélite firma el nonce con su clave privada; el host lo
        // verifica con la pública presentada (seam → winxos-crypto-provider, ADR-0091).
        if !verifier.verify(sat_pubkey, &self.nonce, proof_sig) {
            return Err(PairError::BadProof);
        }
        let id = device_id_hex(&device_id_from_pubkey(sat_pubkey));
        Ok(TrustedDevice {
            device_id: id,
            public_key: hex(sat_pubkey),
            name: name.to_string(),
            paired_at: now,
        })
    }
}

/// Comparación en tiempo constante (evita oráculo de temporización sobre el código).
fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut d = 0u8;
    for i in 0..a.len() {
        d |= a[i] ^ b[i];
    }
    d == 0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto::AllowVerifier;

    struct RejectVerifier;
    impl SignatureVerifier for RejectVerifier {
        fn verify(&self, _pk: &[u8], _m: &[u8], _s: &[u8]) -> bool {
            false
        }
    }

    #[test]
    fn code_is_six_digits_and_stable_for_same_inputs() {
        let s = PairingSession::begin(b"host-pk", 1000, b"seed");
        assert_eq!(s.code.len(), CODE_DIGITS);
        assert!(s.code.chars().all(|c| c.is_ascii_digit()));
        let s2 = PairingSession::begin(b"host-pk", 1000, b"seed");
        assert_eq!(s.code, s2.code);
        // Distinta entropía → (casi siempre) distinto código; al menos distinto nonce path.
        let s3 = PairingSession::begin(b"host-pk", 1000, b"otra-seed");
        assert_ne!(s.nonce, s3.nonce);
    }

    #[test]
    fn happy_path_pairs_device() {
        let s = PairingSession::begin(b"host-pk", 1000, b"seed");
        let dev = s
            .complete(&s.code, b"sat-pubkey", b"sig", "orbe-salon", 1010, &AllowVerifier)
            .unwrap();
        assert_eq!(dev.name, "orbe-salon");
        assert!(!dev.device_id.is_empty());
    }

    #[test]
    fn wrong_code_is_rejected() {
        let s = PairingSession::begin(b"host-pk", 1000, b"seed");
        let e = s.complete("000000", b"sat", b"sig", "x", 1010, &AllowVerifier);
        // Si por azar el código fuese 000000, forzamos otro distinto.
        if s.code != "000000" {
            assert_eq!(e.unwrap_err(), PairError::CodeMismatch);
        }
    }

    #[test]
    fn expired_session_is_rejected() {
        let s = PairingSession::begin(b"host-pk", 1000, b"seed");
        let e = s.complete(&s.code, b"sat", b"sig", "x", 1000 + PAIRING_TTL_SECS + 1, &AllowVerifier);
        assert_eq!(e.unwrap_err(), PairError::Expired);
    }

    #[test]
    fn bad_proof_signature_is_rejected() {
        let s = PairingSession::begin(b"host-pk", 1000, b"seed");
        let e = s.complete(&s.code, b"sat", b"badsig", "x", 1010, &RejectVerifier);
        assert_eq!(e.unwrap_err(), PairError::BadProof);
    }

    #[test]
    fn qr_payload_carries_code_and_nonce() {
        let s = PairingSession::begin(b"host-pk", 1000, b"seed");
        let qr = s.qr_payload();
        assert!(qr.starts_with("wxsat-pair:"));
        assert!(qr.contains(&s.code));
    }
}
