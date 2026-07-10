// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// winx-voiced — JarWinX voice dispatch service (Tier 3, ADR-0085).
//
// Consumes the jarwinx-mesh routing surface (`mesh.route_nearest`,
// `mesh.list_satellites`, `mesh.touch`) and applies the `audio.routing` policy
// (single | broadcast | follow) to decide which satellite(s) play a response.
// The TTS step (`tts` module) synthesizes the reply to WAV bytes via the
// winx-tts engine (W1); STT still lives in the bridge. This crate is the
// routing/policy + TTS-dispatch layer ADR-0085 introduces. Native Rust per the Tier 3 language
// convention (NOTAS-INGENIERIA.md §8.1), sibling to jarwinx-mesh.

pub mod dispatcher;
pub mod tts;
pub mod mesh_client;
pub mod policy;
