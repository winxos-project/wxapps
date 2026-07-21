// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

//! # winx-satd — plano de control de satélites JarWinX (`wxsat/1`, ADR-0100)
//!
//! Implementa el **contrato de dispositivo companion de borde** que el ADR-0085 asumía
//! sin especificar: identidad Ed25519 + `device_id`, emparejamiento OOB, esquema de
//! capacidades firmado, mensajería framed `wxsat/1`, OTA firmado A/B con anti-rollback y
//! AuditLog encadenado. El firmware vive en el sister-repo `ESP32S3-JarWinX` (no es Tier
//! 0–4). Este daemon es Tier 3 y **media** todo acceso del satélite al AKI (regla «no
//! exponer AKI a la red», ADR-0037): las capacidades se publican como tools `sat.<id>.*`.
//!
//! La criptografía real (verificar firmas Ed25519/minisign, handshake X25519+ML-KEM-768)
//! se delega en `winxos-crypto-provider` (ADR-0091) vía el seam [`crypto::SignatureVerifier`]
//! y en `jarwinx-mesh` (el canal cifrado). Sin proveedor real cableado, el verificador por
//! defecto es [`crypto::DenyAllVerifier`] (fail-closed).
//!
//! Los módulos de protocolo son **platform-independent** y se testean en cualquier host;
//! el transporte del mesh ([`mesh_client`]) es solo-UNIX (cfg-gated).

pub mod audit;
pub mod caps;
pub mod crypto;
pub mod identity;
pub mod manager;
pub mod ota;
pub mod pairing;
pub mod wire;

#[cfg(unix)]
pub mod mesh_client;

pub use audit::{AuditEntry, AuditLog};
pub use caps::CapabilityDescriptor;
pub use crypto::{DenyAllVerifier, SignatureVerifier};
pub use identity::{device_id_from_pubkey, device_id_hex, TrustStore, TrustedDevice};
pub use manager::{Handled, SatelliteManager};
pub use ota::{FwVersion, OtaOffer, OtaReject, OtaSlot};
pub use pairing::{PairError, PairingSession};
pub use wire::{DeviceId, Frame, MsgType, WireError, WXSAT_VERSION};
