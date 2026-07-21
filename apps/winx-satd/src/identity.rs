// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Identidad de dispositivo y lista de confianza (ADR-0100 §2/§3).
//
// El satélite genera en primer arranque un par Ed25519 (eFuse + flash encryption, secure
// boot) — eso vive en el firmware (sister-repo `ESP32S3-JarWinX`). El **host** deriva el
// `device_id` de la clave pública y mantiene la **lista de pares de confianza** del mesh
// (sin directorio central, sin nube — ADR-0003).

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::crypto::{hex, sha256};
use crate::wire::DeviceId;

/// Deriva el `device_id` (16 bytes) de la clave pública Ed25519 (ADR-0100 §2).
/// Inmutable y estable durante toda la vida del dispositivo.
pub fn device_id_from_pubkey(public_key: &[u8]) -> DeviceId {
    let h = sha256(public_key);
    let mut id = [0u8; 16];
    id.copy_from_slice(&h[..16]);
    id
}

/// `device_id` como cadena hex (forma canónica en mDNS/UI, ADR-0085 TXT records).
pub fn device_id_hex(id: &DeviceId) -> String {
    hex(id)
}

/// Un par de confianza establecido por emparejamiento OOB.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TrustedDevice {
    pub device_id: String,
    /// Clave pública Ed25519 (hex) para verificar firmas del dispositivo.
    pub public_key: String,
    /// Nombre legible (de los TXT mDNS / setup).
    pub name: String,
    /// Momento del emparejamiento (epoch secs).
    pub paired_at: u64,
}

/// Lista de dispositivos de confianza del host. Persistible como JSON (sin nube).
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct TrustStore {
    devices: BTreeMap<String, TrustedDevice>,
}

impl TrustStore {
    pub fn new() -> Self {
        Self::default()
    }

    /// Añade/actualiza un par de confianza (resultado de un emparejamiento OOB válido).
    pub fn add(&mut self, dev: TrustedDevice) {
        self.devices.insert(dev.device_id.clone(), dev);
    }

    /// Elimina un dispositivo (des-emparejado / rotación de clave, ADR-0100 §Riesgos).
    pub fn remove(&mut self, device_id: &str) -> bool {
        self.devices.remove(device_id).is_some()
    }

    pub fn is_trusted(&self, device_id: &str) -> bool {
        self.devices.contains_key(device_id)
    }

    pub fn get(&self, device_id: &str) -> Option<&TrustedDevice> {
        self.devices.get(device_id)
    }

    /// Clave pública (bytes) de un dispositivo de confianza, para verificar sus firmas.
    pub fn public_key(&self, device_id: &str) -> Option<Vec<u8>> {
        self.devices.get(device_id).and_then(|d| decode_hex(&d.public_key))
    }

    pub fn list(&self) -> Vec<&TrustedDevice> {
        self.devices.values().collect()
    }

    pub fn load_json(json: &str) -> anyhow::Result<Self> {
        Ok(serde_json::from_str(json)?)
    }

    pub fn to_json(&self) -> String {
        serde_json::to_string_pretty(self).unwrap_or_else(|_| "{}".into())
    }
}

/// Decodifica hex → bytes (para claves públicas). `None` si no es hex par válido.
pub fn decode_hex(s: &str) -> Option<Vec<u8>> {
    if s.len() % 2 != 0 {
        return None;
    }
    let mut out = Vec::with_capacity(s.len() / 2);
    let b = s.as_bytes();
    for pair in b.chunks_exact(2) {
        let hi = (pair[0] as char).to_digit(16)?;
        let lo = (pair[1] as char).to_digit(16)?;
        out.push((hi * 16 + lo) as u8);
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn device_id_is_stable_and_16_bytes() {
        let pk = b"ed25519-public-key-bytes-example";
        let a = device_id_from_pubkey(pk);
        let b = device_id_from_pubkey(pk);
        assert_eq!(a, b, "device_id debe ser determinista");
        assert_eq!(a.len(), 16);
        // Distinta clave → distinto id.
        assert_ne!(a, device_id_from_pubkey(b"otra-clave-publica-diferente-xx"));
    }

    #[test]
    fn trust_store_add_remove_query() {
        let mut ts = TrustStore::new();
        let pk = b"clave";
        let id = device_id_hex(&device_id_from_pubkey(pk));
        assert!(!ts.is_trusted(&id));
        ts.add(TrustedDevice {
            device_id: id.clone(),
            public_key: hex(pk),
            name: "orbe-cocina".into(),
            paired_at: 1000,
        });
        assert!(ts.is_trusted(&id));
        assert_eq!(ts.public_key(&id).unwrap(), pk);
        assert!(ts.remove(&id));
        assert!(!ts.is_trusted(&id));
    }

    #[test]
    fn trust_store_json_roundtrip() {
        let mut ts = TrustStore::new();
        ts.add(TrustedDevice {
            device_id: "abcd".into(),
            public_key: "00ff".into(),
            name: "sat".into(),
            paired_at: 42,
        });
        let json = ts.to_json();
        let back = TrustStore::load_json(&json).unwrap();
        assert!(back.is_trusted("abcd"));
    }

    #[test]
    fn decode_hex_rejects_odd_and_nonhex() {
        assert_eq!(decode_hex("00ff"), Some(vec![0, 255]));
        assert_eq!(decode_hex("abc"), None);
        assert_eq!(decode_hex("zz"), None);
    }
}
