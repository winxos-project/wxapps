// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Plano de control de satélites (ADR-0100 §1/§5): orquesta identidad, confianza,
// capacidades, OTA y auditoría. Es la lógica pura del daemon `winx-satd`; el transporte
// (mesh socket) y el servidor viven en `mesh_client`/`main` (cfg-unix). El satélite NUNCA
// habla directo con el AKI: sus capacidades se exponen como tools `sat.<id>.*` que
// winx-satd media (regla «no exponer AKI a la red», ADR-0037).

use std::collections::BTreeMap;

use serde_json::Value;

use crate::audit::AuditLog;
use crate::caps::CapabilityDescriptor;
use crate::crypto::SignatureVerifier;
use crate::identity::{device_id_hex, TrustStore, TrustedDevice};
use crate::ota::{OtaOffer, OtaReject};
use crate::pairing::{PairError, PairingSession};
use crate::wire::{DeviceId, Frame, MsgType};

/// Resultado de procesar un frame entrante del satélite.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Handled {
    /// HELLO aceptado de un dispositivo de confianza.
    HelloOk { device_id: String },
    /// CAPS registradas; nº de tools AKI expuestas.
    CapsRegistered { device_id: String, tools: usize },
    /// PONG con RSSI (alimenta mesh.route_nearest, ADR-0085).
    Pong { device_id: String, rssi: i32 },
    /// Frame rechazado (no confiable / inválido).
    Rejected { reason: String },
    /// Frame reconocido pero sin acción de control (voz/act se enrutan a winx-voiced).
    Passthrough { msg_type: u8 },
}

/// Estado del plano de control de winx-satd.
pub struct SatelliteManager {
    trust: TrustStore,
    /// Capacidades registradas por device_id (hex).
    caps: BTreeMap<String, CapabilityDescriptor>,
    audit: AuditLog,
    verifier: Box<dyn SignatureVerifier>,
    /// Emparejamiento OOB en curso (sólo uno a la vez).
    pending_pair: Option<PairingSession>,
}

impl SatelliteManager {
    pub fn new(verifier: Box<dyn SignatureVerifier>) -> Self {
        Self {
            trust: TrustStore::new(),
            caps: BTreeMap::new(),
            audit: AuditLog::new(),
            verifier,
            pending_pair: None,
        }
    }

    pub fn trust(&self) -> &TrustStore {
        &self.trust
    }

    pub fn audit(&self) -> &AuditLog {
        &self.audit
    }

    // ── Emparejamiento OOB (ADR-0100 §3) ────────────────────────────────────

    /// Inicia un emparejamiento; devuelve el QR/código a mostrar en Settings.
    pub fn begin_pairing(&mut self, host_pubkey: &[u8], now: u64, seed: &[u8]) -> String {
        let session = PairingSession::begin(host_pubkey, now, seed);
        let qr = session.qr_payload();
        self.pending_pair = Some(session);
        qr
    }

    /// Completa el emparejamiento en curso con lo presentado por el satélite.
    pub fn complete_pairing(
        &mut self,
        presented_code: &str,
        sat_pubkey: &[u8],
        proof_sig: &[u8],
        name: &str,
        now: u64,
    ) -> Result<TrustedDevice, PairError> {
        let session = self.pending_pair.take().ok_or(PairError::Expired)?;
        let dev = session.complete(presented_code, sat_pubkey, proof_sig, name, now, self.verifier.as_ref())?;
        self.trust.add(dev.clone());
        self.audit.append(now, "pair", &dev.device_id, name);
        Ok(dev)
    }

    /// Des-empareja un dispositivo (rotación/pérdida de clave).
    pub fn unpair(&mut self, device_id: &str, now: u64) -> bool {
        let removed = self.trust.remove(device_id);
        self.caps.remove(device_id);
        if removed {
            self.audit.append(now, "unpair", device_id, "");
        }
        removed
    }

    // ── Procesado de frames wxsat/1 ─────────────────────────────────────────

    /// Procesa un frame entrante. Rechaza cualquier frame de un dispositivo no confiable
    /// (deny-all: sólo pares emparejados, ADR-0100 §3).
    pub fn handle_frame(&mut self, frame: &Frame, now: u64) -> Handled {
        let dev_hex = device_id_hex(&frame.device_id);
        if !self.trust.is_trusted(&dev_hex) {
            return Handled::Rejected { reason: format!("dispositivo no emparejado: {dev_hex}") };
        }
        match frame.msg_type {
            MsgType::Hello => Handled::HelloOk { device_id: dev_hex },
            MsgType::Caps => self.handle_caps(&dev_hex, frame, now),
            MsgType::Pong => self.handle_pong(&dev_hex, frame),
            MsgType::Ping => Handled::Passthrough { msg_type: frame.msg_type as u8 },
            // Voz/acción se enrutan a winx-voiced (audio) / dispatcher de capacidades.
            MsgType::VoiceReq | MsgType::VoiceResp | MsgType::Act | MsgType::Notify => {
                Handled::Passthrough { msg_type: frame.msg_type as u8 }
            }
            MsgType::OtaOffer | MsgType::OtaChunk | MsgType::OtaAck => {
                Handled::Passthrough { msg_type: frame.msg_type as u8 }
            }
            MsgType::Error => Handled::Passthrough { msg_type: frame.msg_type as u8 },
        }
    }

    fn handle_caps(&mut self, dev_hex: &str, frame: &Frame, now: u64) -> Handled {
        // El payload CAPS es `{ "descriptor": {...}, "sig": "hex" }`. Verifica la firma
        // del descriptor con la clave del par de confianza (seam ADR-0091).
        let Ok(v) = frame.payload_json() else {
            return Handled::Rejected { reason: "CAPS: payload no es JSON".into() };
        };
        let Some(desc_val) = v.get("descriptor") else {
            return Handled::Rejected { reason: "CAPS: falta 'descriptor'".into() };
        };
        let Ok(desc) = serde_json::from_value::<CapabilityDescriptor>(desc_val.clone()) else {
            return Handled::Rejected { reason: "CAPS: descriptor inválido".into() };
        };
        let sig = v.get("sig").and_then(Value::as_str).unwrap_or("");
        let sig_bytes = crate::identity::decode_hex(sig).unwrap_or_default();
        let pk = match self.trust.public_key(dev_hex) {
            Some(pk) => pk,
            None => return Handled::Rejected { reason: "CAPS: sin clave pública de confianza".into() },
        };
        if !desc.verify(&pk, &sig_bytes, self.verifier.as_ref()) {
            return Handled::Rejected { reason: "CAPS: firma del descriptor inválida".into() };
        }
        let n = desc.aki_tools(dev_hex).len();
        self.caps.insert(dev_hex.to_string(), desc);
        self.audit.append(now, "caps", dev_hex, &format!("{n} tools"));
        Handled::CapsRegistered { device_id: dev_hex.to_string(), tools: n }
    }

    fn handle_pong(&mut self, dev_hex: &str, frame: &Frame) -> Handled {
        let rssi = frame
            .payload_json()
            .ok()
            .and_then(|v| v.get("rssi").and_then(Value::as_i64))
            .unwrap_or(0) as i32;
        Handled::Pong { device_id: dev_hex.to_string(), rssi }
    }

    // ── Exposición al AKI (ADR-0100 §5) ─────────────────────────────────────

    /// Tools AKI `sat.<id>.*` de un dispositivo (vacío si no registró CAPS).
    pub fn aki_tools_for(&self, device_id: &str) -> Vec<Value> {
        self.caps.get(device_id).map(|c| c.aki_tools(device_id)).unwrap_or_default()
    }

    /// Todas las tools de satélite expuestas al catálogo AKI.
    pub fn all_aki_tools(&self) -> Vec<Value> {
        let mut out = Vec::new();
        for (id, caps) in &self.caps {
            out.extend(caps.aki_tools(id));
        }
        out
    }

    // ── OTA (ADR-0100 §7) ───────────────────────────────────────────────────

    /// Valida una oferta OTA para un dispositivo (anti-rollback + firma) antes de enviarla.
    pub fn validate_ota(
        &mut self,
        device_id: &str,
        offer: &OtaOffer,
        installed: &str,
        release_pubkey: &[u8],
        now: u64,
    ) -> Result<(), OtaReject> {
        let r = offer.verify_applicable(installed, release_pubkey, self.verifier.as_ref());
        let detail = match &r {
            Ok(()) => format!("{installed}→{}", offer.version),
            Err(e) => format!("rechazada: {e}"),
        };
        self.audit.append(now, "ota", device_id, &detail);
        r
    }

    /// Frame HELLO para arrancar un handshake host→sat (identidad del host + nonce).
    pub fn hello_frame(device_id: DeviceId, host_pubkey_hex: &str, nonce_hex: &str) -> Frame {
        Frame::json(
            MsgType::Hello,
            device_id,
            &serde_json::json!({ "pubkey": host_pubkey_hex, "nonce": nonce_hex, "proto": "wxsat/1" }),
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::caps::CapabilityDescriptor;
    use crate::crypto::AllowVerifier;
    use crate::identity::{device_id_from_pubkey, device_id_hex};
    use crate::wire::Frame;
    use serde_json::json;

    fn mgr() -> SatelliteManager {
        SatelliteManager::new(Box::new(AllowVerifier))
    }

    fn pair_a_device(m: &mut SatelliteManager, pk: &[u8]) -> DeviceId {
        let qr = m.begin_pairing(b"host-pk", 1000, b"seed");
        // Extrae el código del QR `wxsat-pair:CODE?n=...`.
        let code = qr.strip_prefix("wxsat-pair:").unwrap().split('?').next().unwrap().to_string();
        m.complete_pairing(&code, pk, b"proof", "orbe", 1005).unwrap();
        device_id_from_pubkey(pk)
    }

    #[test]
    fn untrusted_device_frames_are_rejected() {
        let mut m = mgr();
        let f = Frame::json(MsgType::Hello, [0x11; 16], &json!({}));
        assert!(matches!(m.handle_frame(&f, 1), Handled::Rejected { .. }));
    }

    #[test]
    fn pair_then_hello_ok() {
        let mut m = mgr();
        let id = pair_a_device(&mut m, b"sat-pubkey-1");
        let f = Frame::json(MsgType::Hello, id, &json!({}));
        assert_eq!(m.handle_frame(&f, 2), Handled::HelloOk { device_id: device_id_hex(&id) });
    }

    #[test]
    fn caps_register_and_expose_aki_tools() {
        let mut m = mgr();
        let pk = b"sat-pubkey-2";
        let id = pair_a_device(&mut m, pk);
        let desc = CapabilityDescriptor {
            mic: true, spk: true, screen: false,
            sensors: vec!["temp".into()], actuators: vec![],
            version: "1.0.0".into(), fw_hash: "aa".into(),
        };
        let f = Frame::json(MsgType::Caps, id, &json!({ "descriptor": desc, "sig": "00" }));
        match m.handle_frame(&f, 3) {
            Handled::CapsRegistered { tools, .. } => assert_eq!(tools, 3), // speak, listen, sensor.read
            other => panic!("esperaba CapsRegistered, fue {other:?}"),
        }
        let tools = m.aki_tools_for(&device_id_hex(&id));
        assert!(tools.iter().any(|t| t["id"] == format!("sat.{}.speak", device_id_hex(&id))));
    }

    #[test]
    fn pong_extracts_rssi() {
        let mut m = mgr();
        let id = pair_a_device(&mut m, b"sat-pubkey-3");
        let f = Frame::json(MsgType::Pong, id, &json!({ "rssi": -55 }));
        assert_eq!(m.handle_frame(&f, 4), Handled::Pong { device_id: device_id_hex(&id), rssi: -55 });
    }

    #[test]
    fn unpair_removes_trust_and_caps() {
        let mut m = mgr();
        let id = pair_a_device(&mut m, b"sat-pubkey-4");
        assert!(m.unpair(&device_id_hex(&id), 5));
        let f = Frame::json(MsgType::Hello, id, &json!({}));
        assert!(matches!(m.handle_frame(&f, 6), Handled::Rejected { .. }));
    }

    #[test]
    fn audit_chain_records_pairing_and_verifies() {
        let mut m = mgr();
        pair_a_device(&mut m, b"sat-pubkey-5");
        assert!(m.audit().verify());
        assert!(m.audit().entries().iter().any(|e| e.kind == "pair"));
    }

    #[test]
    fn ota_validation_is_audited() {
        let mut m = mgr();
        let id = device_id_hex(&pair_a_device(&mut m, b"sat-pubkey-6"));
        let offer = OtaOffer::new("2.0.0", b"fw", crate::ota::OtaSlot::A, "00");
        m.validate_ota(&id, &offer, "1.0.0", b"release-pk", 7).unwrap();
        assert!(m.audit().entries().iter().any(|e| e.kind == "ota"));
    }
}
