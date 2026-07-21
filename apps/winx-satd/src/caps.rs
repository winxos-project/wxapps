// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Esquema de capacidades y exposición al AKI (ADR-0100 §5).
//
// El satélite anuncia capacidades en los TXT records mDNS (coherente con ADR-0085:
// `kind`, `device_id`, `name`, `caps`, `version`) y en un **descriptor firmado**. Las
// capacidades se exponen al AKI (ADR-0071) como **tools con namespace por dispositivo**
// (`sat.<id>.speak`, `sat.<id>.sensor.read`, `sat.<id>.act`), sujetas al catálogo de
// permisos. El satélite NUNCA habla con el AKI directamente: pasa por winx-satd/winx-voiced
// con whitelist (regla «no exponer AKI a la red», ADR-0037).

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::crypto::SignatureVerifier;

/// Descriptor de capacidades del satélite (`caps` firmado, ADR-0100 §5).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CapabilityDescriptor {
    /// `mic`: puede capturar voz (PTT).
    #[serde(default)]
    pub mic: bool,
    /// `spk`: puede reproducir TTS.
    #[serde(default)]
    pub spk: bool,
    /// `screen`: tiene pantalla (opcional).
    #[serde(default)]
    pub screen: bool,
    /// Sensores disponibles (p. ej. `temp`, `humidity`, `motion`).
    #[serde(default)]
    pub sensors: Vec<String>,
    /// Actuadores disponibles (p. ej. `relay`, `led`, `servo`).
    #[serde(default)]
    pub actuators: Vec<String>,
    /// Versión de firmware/capacidades.
    pub version: String,
    /// Hash del firmware (ata el descriptor a un binario concreto).
    pub fw_hash: String,
}

impl CapabilityDescriptor {
    /// Bytes canónicos sobre los que se calcula/verifica la firma (JSON ordenado).
    pub fn signing_bytes(&self) -> Vec<u8> {
        // serde_json con struct ordena por declaración → determinista.
        serde_json::to_vec(self).unwrap_or_default()
    }

    /// Verifica la firma del descriptor con la clave pública del dispositivo (seam
    /// `winxos-crypto-provider`, ADR-0091). Fail-closed: sin verificador real, rechaza.
    pub fn verify(&self, public_key: &[u8], sig: &[u8], verifier: &dyn SignatureVerifier) -> bool {
        verifier.verify(public_key, &self.signing_bytes(), sig)
    }

    /// Genera las **tools AKI** con namespace por dispositivo derivadas de las capacidades.
    /// `device_id` = hex del id (ADR-0100 §5). Cada tool declara su nivel de permiso
    /// (lectura L1 / acción L2), consistente con el catálogo AKI (ADR-0071/0016).
    pub fn aki_tools(&self, device_id: &str) -> Vec<Value> {
        let mut tools = Vec::new();
        let ns = format!("sat.{device_id}");
        if self.spk {
            tools.push(tool(&format!("{ns}.speak"), "L2", "Reproducir TTS en el satélite"));
        }
        if self.mic {
            tools.push(tool(&format!("{ns}.listen"), "L2", "Capturar voz (PTT) del satélite"));
        }
        for s in &self.sensors {
            tools.push(tool(
                &format!("{ns}.sensor.read"),
                "L1",
                &format!("Leer sensor '{s}' del satélite"),
            ));
        }
        for a in &self.actuators {
            tools.push(tool(
                &format!("{ns}.act"),
                "L2",
                &format!("Accionar '{a}' del satélite"),
            ));
        }
        tools
    }
}

fn tool(id: &str, level: &str, desc: &str) -> Value {
    json!({
        "id": id,
        "description": desc,
        "level": level,
        "origin": "satellite",
        "trust": "paired",
        "schema": {}
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto::{AllowVerifier, DenyAllVerifier};

    fn voice_orb() -> CapabilityDescriptor {
        CapabilityDescriptor {
            mic: true,
            spk: true,
            screen: false,
            sensors: vec!["temp".into()],
            actuators: vec!["relay".into()],
            version: "1.0.0".into(),
            fw_hash: "abcd".into(),
        }
    }

    #[test]
    fn aki_tools_namespaced_by_device() {
        let caps = voice_orb();
        let tools = caps.aki_tools("deadbeef");
        let ids: Vec<&str> = tools.iter().map(|t| t["id"].as_str().unwrap()).collect();
        assert!(ids.contains(&"sat.deadbeef.speak"));
        assert!(ids.contains(&"sat.deadbeef.listen"));
        assert!(ids.contains(&"sat.deadbeef.sensor.read"));
        assert!(ids.contains(&"sat.deadbeef.act"));
        // speak es acción (L2); sensor.read es lectura (L1).
        let speak = tools.iter().find(|t| t["id"] == "sat.deadbeef.speak").unwrap();
        assert_eq!(speak["level"], "L2");
        let sensor = tools.iter().find(|t| t["id"] == "sat.deadbeef.sensor.read").unwrap();
        assert_eq!(sensor["level"], "L1");
    }

    #[test]
    fn descriptor_without_caps_exposes_no_tools() {
        let caps = CapabilityDescriptor {
            mic: false,
            spk: false,
            screen: false,
            sensors: vec![],
            actuators: vec![],
            version: "1.0.0".into(),
            fw_hash: "00".into(),
        };
        assert!(caps.aki_tools("x").is_empty());
    }

    #[test]
    fn verify_uses_signing_bytes_and_seam() {
        let caps = voice_orb();
        assert!(caps.verify(b"pk", b"sig", &AllowVerifier));
        assert!(!caps.verify(b"pk", b"sig", &DenyAllVerifier));
    }

    #[test]
    fn signing_bytes_are_deterministic() {
        assert_eq!(voice_orb().signing_bytes(), voice_orb().signing_bytes());
    }
}
