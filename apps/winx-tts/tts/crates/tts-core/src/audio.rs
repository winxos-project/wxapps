//! E/S de audio. Escritura de waveform f32 [-1, 1] a `.wav` PCM 16-bit y
//! reproduccion local via PipeWire (`pw-cat`/`pw-play`) o ALSA (`aplay`).
//!
//! Mapea a: `TTS/utils/audio/` (save_wav). La reproduccion es 100% local
//! (ADR-0003): se canaliza un WAV en memoria al stdin del reproductor del
//! sistema. El binario es inyectable (`play_with`) para tests y para fijar el
//! backend (winx-audio/PipeWire, ADR-0088).

use std::io::{Cursor, Write};
use std::path::Path;
use std::process::{Command, Stdio};

use crate::error::{Result, TtsError};

/// Cuantiza una waveform mono (f32 en [-1, 1]) a PCM 16-bit con el `WavSpec`.
fn write_samples<W: std::io::Write + std::io::Seek>(
    w: W,
    samples: &[f32],
    sample_rate: u32,
) -> Result<()> {
    let spec = hound::WavSpec {
        channels: 1,
        sample_rate,
        bits_per_sample: 16,
        sample_format: hound::SampleFormat::Int,
    };
    let mut writer = hound::WavWriter::new(w, spec)?;
    for &s in samples {
        let clamped = s.clamp(-1.0, 1.0);
        let v = (clamped * i16::MAX as f32).round() as i16;
        writer.write_sample(v)?;
    }
    writer.finalize()?;
    Ok(())
}

/// Escribe una waveform mono (f32 en [-1, 1]) como WAV PCM 16-bit a fichero.
pub fn write_wav<P: AsRef<Path>>(path: P, samples: &[f32], sample_rate: u32) -> Result<()> {
    let file = std::fs::File::create(path)?;
    write_samples(std::io::BufWriter::new(file), samples, sample_rate)
}

/// Serializa la waveform a un WAV completo en memoria (cabecera RIFF + datos).
/// Util para canalizar a un reproductor o para streaming.
pub fn wav_bytes(samples: &[f32], sample_rate: u32) -> Result<Vec<u8>> {
    let mut cur = Cursor::new(Vec::new());
    write_samples(&mut cur, samples, sample_rate)?;
    Ok(cur.into_inner())
}

/// Candidatos de reproductor, en orden de preferencia (PipeWire primero).
/// `{}` no se usa; cada candidato lee un WAV por stdin con `-`/`-p`.
const DEFAULT_PLAYERS: &[(&str, &[&str])] = &[
    ("pw-cat", &["--playback", "-"]),
    ("pw-play", &["-"]),
    ("aplay", &["-q", "-"]),
    ("paplay", &["-"]),
];

/// Reproduce la waveform mono [-1,1] con `program` (recibe un WAV por stdin).
/// Inyectable para tests y para fijar el backend.
pub fn play_with(program: &str, args: &[&str], samples: &[f32], sample_rate: u32) -> Result<()> {
    let wav = wav_bytes(samples, sample_rate)?;
    let mut child = Command::new(program)
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| TtsError::Audio(format!("no se pudo lanzar {program}: {e}")))?;
    {
        let stdin = child
            .stdin
            .as_mut()
            .ok_or_else(|| TtsError::Audio("sin stdin del reproductor".into()))?;
        // EPIPE si el reproductor cierra antes: se reporta al esperar el status.
        let _ = stdin.write_all(&wav);
    }
    let status = child
        .wait()
        .map_err(|e| TtsError::Audio(format!("esperando a {program}: {e}")))?;
    if status.success() {
        Ok(())
    } else {
        Err(TtsError::Audio(format!("{program} salio con {status}")))
    }
}

/// Reproduce la waveform probando los reproductores por defecto (PipeWire→ALSA).
/// Devuelve error solo si ninguno esta disponible.
pub fn play(samples: &[f32], sample_rate: u32) -> Result<()> {
    let mut last = TtsError::Audio("ningun reproductor disponible".into());
    for (prog, args) in DEFAULT_PLAYERS {
        match play_with(prog, args, samples, sample_rate) {
            Ok(()) => return Ok(()),
            Err(e) => last = e,
        }
    }
    Err(last)
}

/// Reescalado lineal de `src` a `out_len` muestras. Base del pitch-shift por
/// resampling (combinar con `length_scale` para conservar la duracion).
/// ponytail: para mayor calidad usar un phase-vocoder (ROADMAP W7/E8).
pub fn resample_linear(src: &[f32], out_len: usize) -> Vec<f32> {
    if out_len == 0 || src.is_empty() {
        return Vec::new();
    }
    if src.len() == out_len {
        return src.to_vec();
    }
    let mut out = Vec::with_capacity(out_len);
    let ratio = (src.len() - 1) as f32 / (out_len - 1).max(1) as f32;
    for i in 0..out_len {
        let pos = i as f32 * ratio;
        let i0 = pos.floor() as usize;
        let i1 = (i0 + 1).min(src.len() - 1);
        let frac = pos - i0 as f32;
        out.push(src[i0] * (1.0 - frac) + src[i1] * frac);
    }
    out
}

/// Pitch-shift por resampling: sube/baja el tono `pitch x` conservando ~la
/// duracion (asume que la sintesis ya genero `pitch x` mas frames via
/// `length_scale`). `pitch == 1.0` es identidad.
pub fn pitch_shift(samples: &[f32], pitch: f32) -> Vec<f32> {
    if !(pitch.is_finite()) || (pitch - 1.0).abs() < f32::EPSILON || samples.is_empty() {
        return samples.to_vec();
    }
    let p = pitch.clamp(0.5, 2.0);
    let out_len = ((samples.len() as f32) / p).round() as usize;
    resample_linear(samples, out_len)
}

/// /// Genera un tono sinusoidal (utilidad para probar la cadena de audio sin modelo).
pub fn sine_wave(freq_hz: f32, secs: f32, sample_rate: u32) -> Vec<f32> {
    let n = (secs * sample_rate as f32) as usize;
    (0..n)
        .map(|i| {
            let t = i as f32 / sample_rate as f32;
            (2.0 * std::f32::consts::PI * freq_hz * t).sin() * 0.5
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sine_tiene_longitud_correcta() {
        let sr = 8000;
        let w = sine_wave(440.0, 0.5, sr);
        assert_eq!(w.len(), 4000);
        assert!(w.iter().all(|v| (-1.0..=1.0).contains(v)));
    }

    #[test]
    fn wav_bytes_cabecera_riff_y_tamano() {
        let w = sine_wave(440.0, 0.01, 8000); // 80 muestras
        let b = wav_bytes(&w, 8000).unwrap();
        assert_eq!(&b[0..4], b"RIFF");
        assert_eq!(&b[8..12], b"WAVE");
        // 44 bytes de cabecera + 2 bytes/muestra
        assert_eq!(b.len(), 44 + 80 * 2);
    }

    #[test]
    fn play_with_programa_inexistente_es_error() {
        let w = sine_wave(440.0, 0.01, 8000);
        assert!(play_with("/winx/no-such-player", &[], &w, 8000).is_err());
    }

    #[test]
    fn resample_y_pitch() {
        let s = vec![0.0f32, 1.0, 2.0, 3.0];
        assert_eq!(resample_linear(&s, 4), s);
        assert_eq!(resample_linear(&s, 0).len(), 0);
        assert_eq!(resample_linear(&s, 7).len(), 7);
        assert_eq!(pitch_shift(&s, 1.0), s);                 // identidad
        assert_eq!(pitch_shift(&s, 2.0).len(), 2);           // n/2
        assert!(pitch_shift(&[], 2.0).is_empty());
    }

    #[test]
    fn play_with_consumidor_ok() {
        // `dd` consume el stdin y termina con exito (sin audio real).
        let w = sine_wave(440.0, 0.01, 8000);
        let r = play_with("dd", &["of=/dev/null", "status=none"], &w, 8000);
        assert!(r.is_ok(), "play_with(dd) deberia funcionar: {r:?}");
    }
}
