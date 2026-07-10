// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// winx-voiced (ADR-0085): daemon de despacho de voz + CLI de diagnóstico.
//
//   winx-voiced daemon                — servicio: JSON-RPC en /run/winx/voiced.sock
//   winx-voiced satellites
//   winx-voiced decide [--origin <device_id>] [--intent speak|act|notify] [--config <path>]
//   winx-voiced speak  --text <txt> [...]
//
// El daemon expone voice.status / voice.decide / voice.speak / voice.reload
// (JSON-RPC 2.0 por línea, mismo patrón que jarwinx-mesh). El WAV sintetizado
// se devuelve en base64 para que el llamante (winx-akid / winx-speech) lo
// reproduzca en el destino que indique el plan.

use serde_json::json;

use winx_voiced::dispatcher::{decide, dispatch_audio};
use winx_voiced::mesh_client::{MeshApi, MeshClient};
use winx_voiced::policy::load_config;
use winx_voiced::tts::{load_tts_config, TtsEngine, WinxTtsCli};

mod daemon;

fn flag<'a>(args: &'a [String], name: &str) -> Option<&'a str> {
    args.iter()
        .position(|a| a == name)
        .and_then(|i| args.get(i + 1))
        .map(|s| s.as_str())
}

fn usage() {
    eprintln!(
        "Usage:
  winx-voiced daemon [--config <path>]   — servicio (socket /run/winx/voiced.sock)
  winx-voiced satellites
  winx-voiced decide [--origin <device_id>] [--intent speak|act|notify] [--config <path>]
  winx-voiced speak  --text <txt> [--origin <device_id>] [--out <wav>] [--config <path>]

The jarwinx-mesh daemon must be running (socket /run/winx/mesh.sock).
`speak` synthesizes via winx-tts (set WINX_TTS_VOICE_DIR or [tts] model_dir)."
    );
}

fn run() -> anyhow::Result<()> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mesh = MeshClient::new();

    match args.first().map(|s| s.as_str()) {
        Some("daemon") => daemon::run(flag(&args, "--config").map(str::to_owned)),
        Some("satellites") => {
            let sats = mesh.list_satellites()?;
            for s in &sats {
                println!(
                    "{:<28}  caps={}  id={}",
                    s.device_id.clone().unwrap_or_else(|| "?".to_owned()),
                    s.caps.join(","),
                    s.id
                );
            }
            println!("{} satellite(s).", sats.len());
            Ok(())
        }
        Some("decide") => {
            let intent = flag(&args, "--intent").unwrap_or("speak");
            let origin = flag(&args, "--origin");
            let cfg = load_config(flag(&args, "--config"));
            let dec = decide(&mesh, &cfg, origin, intent)?;
            println!(
                "{}",
                serde_json::to_string_pretty(&json!({
                    "policy": dec.plan.reason,
                    "routing_reason": dec.route_reason,
                    "primary_device": dec.primary_device,
                    "return_to": dec.plan.return_to,
                    "push_to": dec.plan.push_to,
                    "include_pc": dec.plan.include_pc,
                }))?
            );
            Ok(())
        }
        Some("speak") => {
            let text = flag(&args, "--text")
                .ok_or_else(|| anyhow::anyhow!("falta --text"))?;
            let intent = flag(&args, "--intent").unwrap_or("speak");
            let origin = flag(&args, "--origin");
            let out = flag(&args, "--out").unwrap_or("response.wav");
            let cfg = load_config(flag(&args, "--config"));
            let tts_cfg = load_tts_config(flag(&args, "--config"));

            // 1) Sintetizar la respuesta a bytes WAV con winx-tts.
            let engine = WinxTtsCli::new(tts_cfg);
            let wav = engine.synthesize(text)?;

            // 2) Decidir el enrutado (cercanía + política de audio).
            let dec = decide(&mesh, &cfg, origin, intent)?;

            // 3) El audio del dispositivo `return_to` se entrega in-band: se
            //    escribe el WAV para que el llamante lo devuelva por HTTP.
            std::fs::write(out, &wav)?;

            // 4) push_to: empuje out-of-band a otros satélites (endpoint de
            //    altavoz del firmware, ADR-0085 acción #6 — pendiente). Por ahora
            //    se reporta como no entregado.
            let undelivered = dispatch_audio(
                &dec.plan,
                &wav,
                |_dev, _wav| false, // sin endpoint de push aún
                None::<fn()>,
            );

            println!(
                "{}",
                serde_json::to_string_pretty(&json!({
                    "wav_bytes": wav.len(),
                    "wav_out": out,
                    "policy": dec.plan.reason,
                    "routing_reason": dec.route_reason,
                    "primary_device": dec.primary_device,
                    "return_to": dec.plan.return_to,
                    "push_to": dec.plan.push_to,
                    "include_pc": dec.plan.include_pc,
                    "push_undelivered": undelivered,
                }))?
            );
            Ok(())
        }
        Some("-h") | Some("--help") | None => {
            usage();
            Ok(())
        }
        Some(other) => {
            eprintln!("error: unknown subcommand: {other}");
            usage();
            std::process::exit(2);
        }
    }
}

fn main() {
    if let Err(e) = run() {
        eprintln!("error: {e:#}");
        std::process::exit(1);
    }
}
