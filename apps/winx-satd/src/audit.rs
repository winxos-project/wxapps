// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// AuditLog encadenado de las acciones del satélite (ADR-0100 §8, ADR-0016).
//
// Toda acción (emparejamiento, OTA, llamada AKI, acción de capacidad) se registra en una
// cadena de hashes verificable offline: `this = H(seq ‖ ts ‖ kind ‖ device ‖ detail ‖
// prev)`. El AuditLog canónico del sistema es BLAKE2s en `kernel/aki` (ADR-0016); winx-satd
// mantiene su propia cadena SHA-256 autocontenida y **la reenvía** para consolidarla. La
// propiedad clave (encadenado a prueba de manipulación) es idéntica.

use serde::{Deserialize, Serialize};

use crate::crypto::{hex, sha256};

/// Una entrada del log de auditoría.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AuditEntry {
    pub seq: u64,
    pub ts: u64,
    /// Tipo de acción: `pair`, `unpair`, `ota`, `aki`, `act`, `voice`.
    pub kind: String,
    /// `device_id` implicado (hex).
    pub device: String,
    /// Detalle libre (tool, versión OTA, resultado…).
    pub detail: String,
    /// Hash de esta entrada (hex).
    pub this_hash: String,
    /// Hash de la entrada previa (hex); `""` en la primera.
    pub prev_hash: String,
}

/// Cadena de auditoría append-only.
#[derive(Debug, Default)]
pub struct AuditLog {
    entries: Vec<AuditEntry>,
}

impl AuditLog {
    pub fn new() -> Self {
        Self::default()
    }

    /// Añade una acción a la cadena y devuelve la entrada creada.
    pub fn append(&mut self, ts: u64, kind: &str, device: &str, detail: &str) -> &AuditEntry {
        let seq = self.entries.len() as u64;
        let prev = self.entries.last().map(|e| e.this_hash.clone()).unwrap_or_default();
        let mut m = Vec::new();
        m.extend_from_slice(&seq.to_le_bytes());
        m.extend_from_slice(&ts.to_le_bytes());
        m.extend_from_slice(kind.as_bytes());
        m.push(0);
        m.extend_from_slice(device.as_bytes());
        m.push(0);
        m.extend_from_slice(detail.as_bytes());
        m.push(0);
        m.extend_from_slice(prev.as_bytes());
        let this = hex(&sha256(&m));
        self.entries.push(AuditEntry {
            seq,
            ts,
            kind: kind.to_string(),
            device: device.to_string(),
            detail: detail.to_string(),
            this_hash: this,
            prev_hash: prev,
        });
        self.entries.last().expect("just pushed")
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    pub fn entries(&self) -> &[AuditEntry] {
        &self.entries
    }

    /// Verifica la integridad de la cadena completa (cada `prev_hash` casa y cada
    /// `this_hash` recomputa). `false` si alguna entrada fue manipulada.
    pub fn verify(&self) -> bool {
        let mut prev = String::new();
        for (i, e) in self.entries.iter().enumerate() {
            if e.seq != i as u64 || e.prev_hash != prev {
                return false;
            }
            let mut m = Vec::new();
            m.extend_from_slice(&e.seq.to_le_bytes());
            m.extend_from_slice(&e.ts.to_le_bytes());
            m.extend_from_slice(e.kind.as_bytes());
            m.push(0);
            m.extend_from_slice(e.device.as_bytes());
            m.push(0);
            m.extend_from_slice(e.detail.as_bytes());
            m.push(0);
            m.extend_from_slice(prev.as_bytes());
            if hex(&sha256(&m)) != e.this_hash {
                return false;
            }
            prev = e.this_hash.clone();
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chain_links_and_verifies() {
        let mut log = AuditLog::new();
        log.append(100, "pair", "dev1", "orbe-cocina");
        log.append(200, "ota", "dev1", "1.0.0→1.1.0");
        log.append(300, "aki", "dev1", "sat.dev1.speak");
        assert_eq!(log.len(), 3);
        assert_eq!(log.entries()[0].prev_hash, "");
        assert_eq!(log.entries()[1].prev_hash, log.entries()[0].this_hash);
        assert!(log.verify());
    }

    #[test]
    fn tampering_breaks_verification() {
        let mut log = AuditLog::new();
        log.append(100, "pair", "dev1", "x");
        log.append(200, "ota", "dev1", "y");
        // Manipular el detalle de una entrada sin recomputar la cadena → verify falla.
        log.entries[0].detail = "MANIPULADO".into();
        assert!(!log.verify());
    }
}
