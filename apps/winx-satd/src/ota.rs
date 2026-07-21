// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// OTA firmado con particiones A/B y anti-rollback (ADR-0100 §7).
//
// El **host** sirve las actualizaciones (no la nube), firmadas con **minisign/Ed25519**
// (mismo patrón que `release.key`, ADR-0045). El dispositivo verifica la firma antes de
// flashear, usa particiones A/B del S3 con rollback automático ante fallo de arranque, y
// aplica **versión monotónica** anti-rollback. Este módulo implementa la lógica del lado
// host: construir la oferta OTA, y la comprobación de versión que el firmware replica.

use serde::{Deserialize, Serialize};

use crate::crypto::{hex, sha256, SignatureVerifier};

/// Versión de firmware semver-lite (`major.minor.patch`) comparable monotónicamente.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct FwVersion {
    pub major: u32,
    pub minor: u32,
    pub patch: u32,
}

impl FwVersion {
    pub fn parse(s: &str) -> Option<Self> {
        let mut it = s.trim().split('.');
        let major = it.next()?.parse().ok()?;
        let minor = it.next()?.parse().ok()?;
        let patch = it.next()?.parse().ok()?;
        if it.next().is_some() {
            return None;
        }
        Some(Self { major, minor, patch })
    }
}

impl std::fmt::Display for FwVersion {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}.{}.{}", self.major, self.minor, self.patch)
    }
}

/// Oferta OTA que el host envía al satélite (frame `OTA_OFFER`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct OtaOffer {
    /// Versión ofrecida.
    pub version: String,
    /// Hash SHA-256 (hex) del binario de firmware.
    pub fw_sha256: String,
    /// Tamaño en bytes.
    pub size: u64,
    /// Firma minisign/Ed25519 (hex) sobre `version ‖ fw_sha256 ‖ size` (ADR-0045).
    pub signature: String,
    /// Partición destino (A/B, la contraria a la activa).
    pub slot: OtaSlot,
}

/// Ranura A/B del ESP32-S3 (ADR-0100 §7).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OtaSlot {
    A,
    B,
}

impl OtaSlot {
    /// La ranura contraria (destino de la actualización = la que NO está activa).
    pub fn other(self) -> Self {
        match self {
            OtaSlot::A => OtaSlot::B,
            OtaSlot::B => OtaSlot::A,
        }
    }
}

/// Motivo de rechazo de una OTA (el firmware aplica la misma lógica).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OtaReject {
    /// La versión ofrecida no es estrictamente mayor que la instalada (anti-rollback).
    NotNewer { current: String, offered: String },
    /// Versión mal formada.
    BadVersion(String),
    /// La firma no verifica (minisign/Ed25519).
    BadSignature,
    /// El hash del binario recibido no coincide con el ofrecido.
    HashMismatch,
}

impl std::fmt::Display for OtaReject {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            OtaReject::NotNewer { current, offered } => {
                write!(f, "OTA rechazada: {offered} no es mayor que la instalada {current} (anti-rollback)")
            }
            OtaReject::BadVersion(v) => write!(f, "versión inválida: {v}"),
            OtaReject::BadSignature => write!(f, "firma OTA inválida (minisign/Ed25519)"),
            OtaReject::HashMismatch => write!(f, "hash del firmware no coincide con la oferta"),
        }
    }
}

/// Mensaje firmado de la oferta (bytes canónicos sobre los que va la firma).
fn ota_signing_bytes(version: &str, fw_sha256: &str, size: u64) -> Vec<u8> {
    let mut m = Vec::new();
    m.extend_from_slice(version.as_bytes());
    m.push(0);
    m.extend_from_slice(fw_sha256.as_bytes());
    m.push(0);
    m.extend_from_slice(&size.to_le_bytes());
    m
}

impl OtaOffer {
    /// Construye una oferta OTA firmando con `signer` (en producción, minisign con
    /// `release.key`). Para test se inyecta una firma directamente vía [`OtaOffer`] manual.
    pub fn new(version: &str, firmware: &[u8], active_slot: OtaSlot, signature_hex: &str) -> Self {
        Self {
            version: version.to_string(),
            fw_sha256: hex(&sha256(firmware)),
            size: firmware.len() as u64,
            signature: signature_hex.to_string(),
            slot: active_slot.other(),
        }
    }

    /// Verifica la oferta que el dispositivo aplicaría: (1) versión estrictamente mayor
    /// que la instalada (anti-rollback), (2) firma válida (seam ADR-0091/0045).
    /// Devuelve `Ok(())` si la OTA es aplicable.
    pub fn verify_applicable(
        &self,
        installed: &str,
        release_pubkey: &[u8],
        verifier: &dyn SignatureVerifier,
    ) -> Result<(), OtaReject> {
        let cur = FwVersion::parse(installed).ok_or_else(|| OtaReject::BadVersion(installed.to_string()))?;
        let off = FwVersion::parse(&self.version).ok_or_else(|| OtaReject::BadVersion(self.version.clone()))?;
        if off <= cur {
            return Err(OtaReject::NotNewer { current: installed.to_string(), offered: self.version.clone() });
        }
        let sig = crate::identity::decode_hex(&self.signature).ok_or(OtaReject::BadSignature)?;
        let msg = ota_signing_bytes(&self.version, &self.fw_sha256, self.size);
        if !verifier.verify(release_pubkey, &msg, &sig) {
            return Err(OtaReject::BadSignature);
        }
        Ok(())
    }

    /// Confirma que el binario recibido corresponde a la oferta (hash), previo a flashear.
    pub fn verify_payload(&self, firmware: &[u8]) -> Result<(), OtaReject> {
        if hex(&sha256(firmware)) == self.fw_sha256 {
            Ok(())
        } else {
            Err(OtaReject::HashMismatch)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::crypto::AllowVerifier;

    struct Reject;
    impl SignatureVerifier for Reject {
        fn verify(&self, _pk: &[u8], _m: &[u8], _s: &[u8]) -> bool {
            false
        }
    }

    #[test]
    fn fw_version_orders_monotonically() {
        assert!(FwVersion::parse("1.2.3").unwrap() < FwVersion::parse("1.2.4").unwrap());
        assert!(FwVersion::parse("1.10.0").unwrap() > FwVersion::parse("1.9.9").unwrap());
        assert!(FwVersion::parse("2.0.0").unwrap() > FwVersion::parse("1.99.99").unwrap());
        assert_eq!(FwVersion::parse("1.2"), None);
    }

    #[test]
    fn slot_other_flips() {
        assert_eq!(OtaSlot::A.other(), OtaSlot::B);
        assert_eq!(OtaSlot::B.other(), OtaSlot::A);
    }

    #[test]
    fn newer_signed_ota_is_applicable() {
        let fw = b"firmware-v2-bytes";
        let offer = OtaOffer::new("1.1.0", fw, OtaSlot::A, "00ff");
        assert_eq!(offer.slot, OtaSlot::B); // destino = ranura contraria a la activa
        offer.verify_applicable("1.0.0", b"release-pk", &AllowVerifier).unwrap();
        offer.verify_payload(fw).unwrap();
    }

    #[test]
    fn rollback_is_rejected() {
        let offer = OtaOffer::new("1.0.0", b"fw", OtaSlot::A, "00");
        let e = offer.verify_applicable("1.2.0", b"pk", &AllowVerifier).unwrap_err();
        assert!(matches!(e, OtaReject::NotNewer { .. }));
        // Igual versión también se rechaza (estrictamente mayor).
        let same = OtaOffer::new("1.2.0", b"fw", OtaSlot::A, "00");
        assert!(matches!(same.verify_applicable("1.2.0", b"pk", &AllowVerifier).unwrap_err(), OtaReject::NotNewer { .. }));
    }

    #[test]
    fn invalid_signature_is_rejected() {
        let offer = OtaOffer::new("2.0.0", b"fw", OtaSlot::A, "00ff");
        assert_eq!(
            offer.verify_applicable("1.0.0", b"pk", &Reject).unwrap_err(),
            OtaReject::BadSignature
        );
    }

    #[test]
    fn payload_hash_mismatch_is_rejected() {
        let offer = OtaOffer::new("2.0.0", b"correct-fw", OtaSlot::A, "00");
        assert_eq!(offer.verify_payload(b"tampered-fw").unwrap_err(), OtaReject::HashMismatch);
    }
}
