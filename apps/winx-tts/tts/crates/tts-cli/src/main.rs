//! Binario `tts`: texto -> waveform `.wav` con un modelo VITS de Coqui
//! convertido a `safetensors`.
//!
//! Estructura esperada de `--model-dir`:
//! ```text
//! model_dir/
//!   config.json        (config de Coqui)
//!   model.safetensors  (pesos convertidos por tools/convert_weights.py)
//!   vocab.json         (opcional; lista ordenada de tokens — recomendado)
//! ```

use std::path::{Path, PathBuf};
use std::time::Instant;

use anyhow::{Context, Result};
use candle_core::DType;
use candle_nn::VarBuilder;
use clap::Parser;

use tts_core::audio;
use tts_core::config::ModelConfig;
use tts_core::device::DeviceKind;
use tts_models::{VitsModel, VitsSynthesisOptions};
use tts_text::{cleaners, OnUnknown, Tokenizer, Vocabulary};

#[derive(Parser, Debug)]
#[command(name = "tts", about = "Sintesis de voz (Coqui VITS) en Rust")]
struct Args {
    /// Texto a sintetizar (alternativa: --text-file).
    #[arg(long)]
    text: Option<String>,

    /// Fichero de texto a sintetizar.
    #[arg(long)]
    text_file: Option<PathBuf>,

    /// Directorio del modelo (config.json + model.safetensors).
    #[arg(long)]
    model_dir: PathBuf,

    /// Fichero WAV de salida.
    #[arg(long, default_value = "out.wav")]
    out: PathBuf,

    /// ID de hablante (modelos multi-speaker).
    #[arg(long)]
    speaker: Option<usize>,

    /// Dispositivo: cpu | cuda | metal.
    #[arg(long, default_value = "cpu")]
    device: String,

    /// Escala de duracion (>1 = mas lento).
    #[arg(long, default_value_t = 1.0)]
    length_scale: f32,

    /// Escala de ruido del prior.
    #[arg(long, default_value_t = 0.667)]
    noise_scale: f32,

    /// Multiplicador de tono (>1 = mas agudo). 1.0 = sin cambio.
    #[arg(long, default_value_t = 1.0)]
    pitch: f32,

    /// Reproduce el audio por el sistema (PipeWire/ALSA) ademas de escribir el WAV.
    #[arg(long)]
    play: bool,

    /// Rate de salida en Hz: si difiere del rate del modelo, remuestrea la
    /// waveform (util para satelites ESP32-S3-JarWinX, que reproducen a un I2S
    /// fijo y saltan la cabecera WAV). 0 = usar el rate del modelo.
    #[arg(long, default_value_t = 0)]
    sample_rate: u32,

    /// Semilla del muestreo.
    #[arg(long, default_value_t = 0)]
    seed: u64,

    /// Solo procesa el texto e imprime los IDs (no carga el modelo).
    /// Util para validar el frontend de texto.
    #[arg(long)]
    dry_run: bool,
}

fn parse_device(s: &str) -> Result<DeviceKind> {
    match s.to_ascii_lowercase().as_str() {
        "cpu" => Ok(DeviceKind::Cpu),
        "cuda" | "gpu" => Ok(DeviceKind::Cuda),
        "metal" => Ok(DeviceKind::Metal),
        other => anyhow::bail!("dispositivo desconocido: {other} (usa cpu|cuda|metal)"),
    }
}

fn read_input_text(args: &Args) -> Result<String> {
    match (&args.text, &args.text_file) {
        (Some(t), _) => Ok(t.clone()),
        (None, Some(p)) => {
            std::fs::read_to_string(p).with_context(|| format!("leyendo {}", p.display()))
        }
        (None, None) => anyhow::bail!("indica --text o --text-file"),
    }
}

/// Carga el vocabulario: `vocab.json` (lista ordenada) si existe; si no, lo
/// deriva de `config.json::characters` (validar contra el modelo).
fn load_vocab(model_dir: &Path, cfg: &ModelConfig) -> Result<Vocabulary> {
    let vocab_path = model_dir.join("vocab.json");
    if vocab_path.exists() {
        let data = std::fs::read_to_string(&vocab_path)?;
        let tokens: Vec<String> =
            serde_json::from_str(&data).context("vocab.json debe ser un array JSON de strings")?;
        let mut v = Vocabulary::from_tokens(tokens);
        v.set_specials(&cfg.characters.pad, &cfg.characters.blank);
        Ok(v)
    } else {
        tracing::warn!("no hay vocab.json; derivando vocabulario de config.characters (validar!)");
        Ok(tts_text::vocab_from_characters(&cfg.characters))
    }
}

fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info".into()),
        )
        .init();

    let args = Args::parse();
    let t0 = Instant::now();

    // --- Frontend de texto ---
    let raw = read_input_text(&args)?;
    let mut cfg = ModelConfig::from_json_file(args.model_dir.join("config.json"))
        .context("cargando config.json")?;

    let cleaned = cleaners::basic_cleaners(&raw);
    let vocab = load_vocab(&args.model_dir, &cfg)?;
    cfg.model_args.num_chars = vocab.len(); // tamaño del vocab → filas del embedding
    let add_blank = true; // VITS por defecto intercala blank
    let tokenizer = Tokenizer::new(vocab, add_blank, OnUnknown::Skip);
    let ids = tokenizer
        .text_to_ids(&cleaned)
        .map_err(|e| anyhow::anyhow!("tokenizacion: {e}"))?;
    tracing::info!(n_ids = ids.len(), "texto tokenizado");

    if args.dry_run {
        println!("texto limpio: {cleaned:?}");
        println!("ids ({}): {:?}", ids.len(), ids);
        return Ok(());
    }

    // --- Modelo ---
    let device = parse_device(&args.device)?.resolve()?;
    let weights = args.model_dir.join("model.safetensors");
    let vb = unsafe {
        VarBuilder::from_mmaped_safetensors(&[weights], DType::F32, &device)
            .context("cargando model.safetensors")?
    };
    let model = VitsModel::load(vb, &cfg.model_args, &device).context("construyendo VITS")?;

    // Pitch por resampling: generar `pitch x` mas largo y comprimir 1/pitch
    // conserva la duracion (ver tts_core::audio::pitch_shift).
    let pitch = if args.pitch.is_finite() && args.pitch > 0.0 {
        args.pitch.clamp(0.5, 2.0)
    } else {
        1.0
    };
    let opts = VitsSynthesisOptions {
        length_scale: args.length_scale.max(0.1) * pitch,
        noise_scale: args.noise_scale,
        speaker_id: args.speaker,
        seed: args.seed,
        ..Default::default()
    };

    let wav = model.infer(&ids, &opts).context("inferencia")?;
    let raw: Vec<f32> = wav.flatten_all()?.to_vec1()?;
    let samples = audio::pitch_shift(&raw, pitch);

    // Rate de salida: remuestrear si se pidio uno distinto al del modelo
    // (compatibilidad ESP32-S3: I2S de reproduccion a rate fijo).
    let model_rate = cfg.audio.sample_rate;
    let (out_samples, out_rate) = if args.sample_rate != 0 && args.sample_rate != model_rate {
        let n = (samples.len() as f64 * args.sample_rate as f64 / model_rate as f64).round()
            as usize;
        (audio::resample_linear(&samples, n), args.sample_rate)
    } else {
        (samples, model_rate)
    };

    audio::write_wav(&args.out, &out_samples, out_rate)
        .map_err(|e| anyhow::anyhow!("escribiendo wav: {e}"))?;

    if args.play {
        if let Err(e) = audio::play(&out_samples, out_rate) {
            tracing::warn!("no se pudo reproducir: {e}");
        }
    }

    tracing::info!(
        out = %args.out.display(),
        n_samples = out_samples.len(),
        secs = out_samples.len() as f32 / out_rate as f32,
        elapsed_ms = t0.elapsed().as_millis() as u64,
        "sintesis completada"
    );
    Ok(())
}
