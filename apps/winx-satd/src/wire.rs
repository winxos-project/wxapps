// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// wxsat/1 — formato de mensajería (ADR-0100 §6).
//
// Frame binario sobre el canal cifrado (X25519+ML-KEM-768 del mesh, ADR-0041): cabecera
// de tamaño fijo + payload. El plano de control (HELLO/CAPS/ACT/NOTIFY/OTA) transporta
// **JSON-RPC 2.0** en el payload (consistente con `mesh.sock` y el LPC de csrss); los
// frames de voz (VOICE_*) llevan audio binario; PING/PONG llevan RSSI para
// `mesh.route_nearest` (ADR-0085).
//
// Cabecera (22 bytes, big-endian):
//   version:u8 | msg_type:u8 | device_id:[u8;16] | len:u32
// El cifrado/descifrado del canal NO vive aquí (lo aporta el transporte del mesh); este
// módulo es la (de)serialización pura del frame — testeable sin red ni cripto.

use std::convert::TryInto;

/// Versión del protocolo (`wxsat/1`).
pub const WXSAT_VERSION: u8 = 1;

/// Tamaño de la cabecera fija.
pub const HEADER_LEN: usize = 1 + 1 + 16 + 4;

/// Límite defensivo del payload (16 MiB): evita que un frame malicioso agote memoria.
pub const MAX_PAYLOAD: usize = 16 * 1024 * 1024;

/// `device_id` = 16 bytes (128 bits truncados del hash de la clave pública, ADR-0100 §2).
pub type DeviceId = [u8; 16];

/// Tipo de mensaje `wxsat/1` (ADR-0100 §6).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum MsgType {
    /// Presentación del dispositivo (identidad + nonce de handshake).
    Hello = 1,
    /// Descriptor de capacidades firmado.
    Caps = 2,
    /// Heartbeat host→sat.
    Ping = 3,
    /// Heartbeat sat→host (incluye RSSI).
    Pong = 4,
    /// Petición de voz (PTT → STT → AKI).
    VoiceReq = 5,
    /// Respuesta de voz (TTS → altavoz del satélite).
    VoiceResp = 6,
    /// Ejecutar una capacidad (`sat.<id>.act`).
    Act = 7,
    /// Notificación host→sat (texto/estado).
    Notify = 8,
    /// OTA: oferta de firmware (versión + hash + firma).
    OtaOffer = 9,
    /// OTA: bloque de firmware.
    OtaChunk = 10,
    /// OTA: confirmación/resultado.
    OtaAck = 11,
    /// Error de protocolo.
    Error = 255,
}

impl MsgType {
    pub fn from_u8(v: u8) -> Option<Self> {
        Some(match v {
            1 => Self::Hello,
            2 => Self::Caps,
            3 => Self::Ping,
            4 => Self::Pong,
            5 => Self::VoiceReq,
            6 => Self::VoiceResp,
            7 => Self::Act,
            8 => Self::Notify,
            9 => Self::OtaOffer,
            10 => Self::OtaChunk,
            11 => Self::OtaAck,
            255 => Self::Error,
            _ => return None,
        })
    }
}

/// Un frame `wxsat/1` decodificado.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Frame {
    pub version: u8,
    pub msg_type: MsgType,
    pub device_id: DeviceId,
    pub payload: Vec<u8>,
}

/// Error de (de)codificación de frame.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WireError {
    /// Buffer más corto que la cabecera.
    Truncated,
    /// `version` distinto del soportado.
    BadVersion(u8),
    /// `msg_type` desconocido.
    BadType(u8),
    /// `len` excede [`MAX_PAYLOAD`].
    TooLarge(usize),
    /// El buffer no contiene el payload completo declarado por `len`.
    Incomplete { need: usize, have: usize },
}

impl std::fmt::Display for WireError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            WireError::Truncated => write!(f, "frame truncado (< cabecera)"),
            WireError::BadVersion(v) => write!(f, "versión wxsat no soportada: {v}"),
            WireError::BadType(t) => write!(f, "msg_type desconocido: {t}"),
            WireError::TooLarge(n) => write!(f, "payload demasiado grande: {n} > {MAX_PAYLOAD}"),
            WireError::Incomplete { need, have } => {
                write!(f, "frame incompleto: faltan {} bytes (need {need}, have {have})", need - have)
            }
        }
    }
}

impl std::error::Error for WireError {}

impl Frame {
    pub fn new(msg_type: MsgType, device_id: DeviceId, payload: Vec<u8>) -> Self {
        Self { version: WXSAT_VERSION, msg_type, device_id, payload }
    }

    /// Frame de control con payload JSON (JSON-RPC 2.0, ADR-0100 §6).
    pub fn json(msg_type: MsgType, device_id: DeviceId, value: &serde_json::Value) -> Self {
        Self::new(msg_type, device_id, serde_json::to_vec(value).unwrap_or_default())
    }

    /// Serializa el frame a bytes (cabecera + payload).
    pub fn encode(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(HEADER_LEN + self.payload.len());
        out.push(self.version);
        out.push(self.msg_type as u8);
        out.extend_from_slice(&self.device_id);
        out.extend_from_slice(&(self.payload.len() as u32).to_be_bytes());
        out.extend_from_slice(&self.payload);
        out
    }

    /// Decodifica un frame de `buf`. Devuelve el frame y cuántos bytes consumió (para
    /// stream framing). Falla con [`WireError`] ante cabecera/longitud inválidas.
    pub fn decode(buf: &[u8]) -> Result<(Frame, usize), WireError> {
        if buf.len() < HEADER_LEN {
            return Err(WireError::Truncated);
        }
        let version = buf[0];
        if version != WXSAT_VERSION {
            return Err(WireError::BadVersion(version));
        }
        let msg_type = MsgType::from_u8(buf[1]).ok_or(WireError::BadType(buf[1]))?;
        let device_id: DeviceId = buf[2..18].try_into().expect("16 bytes");
        let len = u32::from_be_bytes(buf[18..22].try_into().expect("4 bytes")) as usize;
        if len > MAX_PAYLOAD {
            return Err(WireError::TooLarge(len));
        }
        let total = HEADER_LEN + len;
        if buf.len() < total {
            return Err(WireError::Incomplete { need: total, have: buf.len() });
        }
        let payload = buf[HEADER_LEN..total].to_vec();
        Ok((Frame { version, msg_type, device_id, payload }, total))
    }

    /// Interpreta el payload como JSON (para frames de control).
    pub fn payload_json(&self) -> Result<serde_json::Value, serde_json::Error> {
        serde_json::from_slice(&self.payload)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn dev() -> DeviceId {
        [0xAB; 16]
    }

    #[test]
    fn roundtrip_json_control_frame() {
        let f = Frame::json(MsgType::Hello, dev(), &json!({ "nonce": "abc", "pubkey": "deadbeef" }));
        let bytes = f.encode();
        assert_eq!(bytes.len(), HEADER_LEN + f.payload.len());
        let (dec, consumed) = Frame::decode(&bytes).unwrap();
        assert_eq!(consumed, bytes.len());
        assert_eq!(dec.msg_type, MsgType::Hello);
        assert_eq!(dec.device_id, dev());
        assert_eq!(dec.payload_json().unwrap()["nonce"], json!("abc"));
    }

    #[test]
    fn roundtrip_binary_voice_frame() {
        let audio = vec![1u8, 2, 3, 4, 5];
        let f = Frame::new(MsgType::VoiceResp, dev(), audio.clone());
        let (dec, _) = Frame::decode(&f.encode()).unwrap();
        assert_eq!(dec.msg_type, MsgType::VoiceResp);
        assert_eq!(dec.payload, audio);
    }

    #[test]
    fn decode_rejects_truncated_header() {
        assert_eq!(Frame::decode(&[1, 2, 3]).unwrap_err(), WireError::Truncated);
    }

    #[test]
    fn decode_rejects_bad_version() {
        let mut bytes = Frame::new(MsgType::Ping, dev(), vec![]).encode();
        bytes[0] = 9;
        assert_eq!(Frame::decode(&bytes).unwrap_err(), WireError::BadVersion(9));
    }

    #[test]
    fn decode_rejects_unknown_type() {
        let mut bytes = Frame::new(MsgType::Ping, dev(), vec![]).encode();
        bytes[1] = 200;
        assert_eq!(Frame::decode(&bytes).unwrap_err(), WireError::BadType(200));
    }

    #[test]
    fn decode_reports_incomplete_payload_for_streaming() {
        let f = Frame::new(MsgType::OtaChunk, dev(), vec![0u8; 100]);
        let bytes = f.encode();
        // Sólo la cabecera + la mitad del payload → Incomplete con cuánto falta.
        let partial = &bytes[..HEADER_LEN + 40];
        match Frame::decode(partial).unwrap_err() {
            WireError::Incomplete { need, have } => {
                assert_eq!(need, HEADER_LEN + 100);
                assert_eq!(have, HEADER_LEN + 40);
            }
            e => panic!("esperaba Incomplete, fue {e:?}"),
        }
    }

    #[test]
    fn decode_rejects_oversize_len() {
        // Cabecera con len = MAX_PAYLOAD+1 → rechazada sin intentar reservar.
        let mut bytes = vec![WXSAT_VERSION, MsgType::OtaChunk as u8];
        bytes.extend_from_slice(&dev());
        bytes.extend_from_slice(&((MAX_PAYLOAD as u32) + 1).to_be_bytes());
        assert!(matches!(Frame::decode(&bytes).unwrap_err(), WireError::TooLarge(_)));
    }

    #[test]
    fn two_frames_back_to_back_consume_correctly() {
        let a = Frame::json(MsgType::Ping, dev(), &json!({ "seq": 1 }));
        let b = Frame::json(MsgType::Pong, dev(), &json!({ "seq": 1, "rssi": -42 }));
        let mut stream = a.encode();
        stream.extend_from_slice(&b.encode());
        let (fa, na) = Frame::decode(&stream).unwrap();
        assert_eq!(fa.msg_type, MsgType::Ping);
        let (fb, _) = Frame::decode(&stream[na..]).unwrap();
        assert_eq!(fb.msg_type, MsgType::Pong);
        assert_eq!(fb.payload_json().unwrap()["rssi"], json!(-42));
    }
}
