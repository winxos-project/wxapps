// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// winx-satd — daemon del plano de control de satélites (ADR-0100). Escucha frames wxsat/1
// del canal cifrado del mesh, gestiona emparejamiento/OTA y expone las capacidades como
// tools `sat.<id>.*`. El transporte real es un socket UNIX (solo Linux); la lógica del
// protocolo vive en la lib (`winx_satd`), testeable en cualquier host.

#[cfg(unix)]
fn main() -> anyhow::Result<()> {
    use winx_satd::crypto::DenyAllVerifier;
    use winx_satd::manager::SatelliteManager;

    // Verificador de firmas: DenyAll por defecto (fail-closed). En producción se inyecta el
    // binding a winxos-crypto-provider (ADR-0091) tras la revisión §8.3.
    let _manager = SatelliteManager::new(Box::new(DenyAllVerifier));

    eprintln!(
        "winx-satd {} — wxsat/1 control plane (ADR-0100). Verificador: DenyAll (fail-closed).",
        env!("CARGO_PKG_VERSION")
    );
    eprintln!(
        "Nota: §8.3 aprobada (2026-07-02). Restan pasos técnicos: servidor del socket \
         /run/winx/sat.sock + binding real de cripto (winxos-crypto-provider) y mesh."
    );
    // El bucle de servicio (accept en /run/winx/sat.sock + handshake PQC vía mesh) se
    // conecta en la fase de integración §8.3; hoy el daemon valida su arranque y sale.
    Ok(())
}

#[cfg(not(unix))]
fn main() {
    eprintln!("winx-satd: daemon solo-Linux (UNIX socket). La lógica wxsat/1 se testea vía la lib.");
}
