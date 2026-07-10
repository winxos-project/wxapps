// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 WinX OS Project Contributors

//! ABI C estable de `libwinx_tts.so`: motor TTS VITS (candle) para consumo
//! nativo desde C/C++ (winx-speechd, ADR-0057). El motor reusa Coqui (MPL-2.0)
//! y se aisla como `.so` cargada por `dlopen` desde el binario MIT (W6/ADR-0004).
//!
//! Contrato y documentacion de uso en `include/winx_tts.h`.

use std::cell::RefCell;
use std::ffi::{c_char, c_int, CStr, CString};
use std::path::Path;
use std::ptr;

use candle_core::{DType, Device};
use candle_nn::VarBuilder;
use tts_core::config::ModelConfig;
use tts_models::{VitsModel, VitsSynthesisOptions};
use tts_text::{vocab_from_characters, OnUnknown, Tokenizer, Vocabulary};

thread_local! {
    static LAST_ERROR: RefCell<CString> = RefCell::new(CString::new("").unwrap());
}

fn set_error(msg: impl Into<String>) {
    let c = CString::new(msg.into()).unwrap_or_else(|_| CString::new("error").unwrap());
    LAST_ERROR.with(|e| *e.borrow_mut() = c);
}

/// Modelo cargado + frontend de texto. Tras `winx_tts_open` es inmutable y
/// `winx_tts_synthesize` solo lee, asi que es seguro reutilizar el handle.
pub struct WinxTts {
    model: VitsModel,
    tokenizer: Tokenizer,
    sample_rate: u32,
}

fn load_vocab(model_dir: &Path, cfg: &ModelConfig) -> Vocabulary {
    let vocab_path = model_dir.join("vocab.json");
    if let Ok(data) = std::fs::read_to_string(&vocab_path) {
        if let Ok(tokens) = serde_json::from_str::<Vec<String>>(&data) {
            let mut v = Vocabulary::from_tokens(tokens);
            v.set_specials(&cfg.characters.pad, &cfg.characters.blank);
            return v;
        }
    }
    vocab_from_characters(&cfg.characters)
}

fn open_impl(model_dir: &str) -> Result<WinxTts, String> {
    let dir = Path::new(model_dir);
    let mut cfg = ModelConfig::from_json_file(dir.join("config.json"))
        .map_err(|e| format!("config.json: {e}"))?;

    let vocab = load_vocab(dir, &cfg);
    cfg.model_args.num_chars = vocab.len();
    let tokenizer = Tokenizer::new(vocab, true, OnUnknown::Skip);

    let weights = dir.join("model.safetensors");
    let device = Device::Cpu;
    // SAFETY: mmap de un fichero de pesos de confianza (modelo local firmado,
    // ADR-0045). No se modifica mientras el handle viva.
    let vb = unsafe {
        VarBuilder::from_mmaped_safetensors(&[&weights], DType::F32, &device)
            .map_err(|e| format!("model.safetensors: {e}"))?
    };
    let model = VitsModel::load(vb, &cfg.model_args, &device)
        .map_err(|e| format!("construyendo VITS: {e}"))?;

    Ok(WinxTts {
        model,
        tokenizer,
        sample_rate: cfg.audio.sample_rate,
    })
}

fn synth_impl(
    h: &WinxTts,
    text: &str,
    length_scale: f32,
    noise_scale: f32,
    pitch: f32,
    speaker_id: i32,
    seed: u64,
) -> Result<Vec<f32>, String> {
    let cleaned = tts_text::cleaners::basic_cleaners(text);
    let ids = h
        .tokenizer
        .text_to_ids(&cleaned)
        .map_err(|e| format!("tokenizacion: {e}"))?;
    if ids.is_empty() {
        return Ok(Vec::new());
    }

    // Pitch por resampling: generar la voz `pitch x` mas larga (length_scale)
    // y luego comprimirla a 1/pitch -> el tono sube `pitch x` y la duracion
    // vuelve a ~original. pitch=1 => sin cambio.
    let pitch = if pitch.is_finite() && pitch > 0.0 {
        pitch.clamp(0.5, 2.0)
    } else {
        1.0
    };
    let opts = VitsSynthesisOptions {
        length_scale: (length_scale.max(0.1)) * pitch,
        noise_scale,
        speaker_id: if speaker_id < 0 {
            None
        } else {
            Some(speaker_id as usize)
        },
        seed,
        ..Default::default()
    };

    let wav = h.model.infer(&ids, &opts).map_err(|e| format!("inferencia: {e}"))?;
    let samples: Vec<f32> = wav
        .flatten_all()
        .and_then(|t| t.to_vec1::<f32>())
        .map_err(|e| format!("extrayendo audio: {e}"))?;

    Ok(tts_core::audio::pitch_shift(&samples, pitch))
}

// ---------------------------------------------------------------------------
// ABI C
// ---------------------------------------------------------------------------

/// Version de la ABI C (ver `WINX_TTS_ABI_VERSION`).
#[no_mangle]
pub extern "C" fn winx_tts_abi_version() -> u32 {
    1
}

/// Carga un modelo. Devuelve NULL en error (ver `winx_tts_last_error`).
///
/// # Safety
/// `model_dir` debe ser un puntero valido a una cadena C NUL-terminada.
#[no_mangle]
pub unsafe extern "C" fn winx_tts_open(model_dir: *const c_char) -> *mut WinxTts {
    if model_dir.is_null() {
        set_error("model_dir es NULL");
        return ptr::null_mut();
    }
    let dir = match CStr::from_ptr(model_dir).to_str() {
        Ok(s) => s,
        Err(_) => {
            set_error("model_dir no es UTF-8 valido");
            return ptr::null_mut();
        }
    };
    match open_impl(dir) {
        Ok(h) => Box::into_raw(Box::new(h)),
        Err(e) => {
            set_error(e);
            ptr::null_mut()
        }
    }
}

/// Sintetiza texto a PCM f32. Devuelve 0 en exito, !=0 en error.
///
/// # Safety
/// `h` debe venir de `winx_tts_open` (no liberado). `text` cadena C valida.
/// Los punteros de salida deben ser escribibles. El buffer devuelto en
/// `*out_samples` se libera con `winx_tts_free_buffer`.
#[no_mangle]
pub unsafe extern "C" fn winx_tts_synthesize(
    h: *mut WinxTts,
    text: *const c_char,
    length_scale: f32,
    noise_scale: f32,
    pitch: f32,
    speaker_id: i32,
    seed: u64,
    out_samples: *mut *mut f32,
    out_len: *mut usize,
    out_rate: *mut u32,
) -> c_int {
    if h.is_null() || text.is_null() || out_samples.is_null() || out_len.is_null()
        || out_rate.is_null()
    {
        set_error("argumento NULL en winx_tts_synthesize");
        return 1;
    }
    let handle = &*h;
    let text = match CStr::from_ptr(text).to_str() {
        Ok(s) => s,
        Err(_) => {
            set_error("text no es UTF-8 valido");
            return 2;
        }
    };

    match synth_impl(handle, text, length_scale, noise_scale, pitch, speaker_id, seed) {
        Ok(mut samples) => {
            samples.shrink_to_fit();
            let len = samples.len();
            let ptr = samples.as_mut_ptr();
            std::mem::forget(samples); // la propiedad pasa al llamante (free_buffer)
            *out_samples = ptr;
            *out_len = len;
            *out_rate = handle.sample_rate;
            0
        }
        Err(e) => {
            set_error(e);
            3
        }
    }
}

/// Libera un buffer devuelto por `winx_tts_synthesize`.
///
/// # Safety
/// `samples`/`len` deben ser exactamente los devueltos por una llamada previa
/// a `winx_tts_synthesize` (o (NULL, 0)).
#[no_mangle]
pub unsafe extern "C" fn winx_tts_free_buffer(samples: *mut f32, len: usize) {
    if samples.is_null() || len == 0 {
        return;
    }
    // Reconstruye el Vec con cap == len (se hizo shrink_to_fit antes de forget).
    drop(Vec::from_raw_parts(samples, len, len));
}

/// Libera el modelo.
///
/// # Safety
/// `h` debe venir de `winx_tts_open` y no haberse liberado antes.
#[no_mangle]
pub unsafe extern "C" fn winx_tts_close(h: *mut WinxTts) {
    if !h.is_null() {
        drop(Box::from_raw(h));
    }
}

/// Ultimo error del hilo actual. Nunca NULL.
///
/// # Safety
/// La cadena es valida hasta la siguiente llamada a la lib en este hilo.
#[no_mangle]
pub extern "C" fn winx_tts_last_error() -> *const c_char {
    LAST_ERROR.with(|e| e.borrow().as_ptr())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn abi_version_es_1() {
        assert_eq!(winx_tts_abi_version(), 1);
    }

    #[test]
    fn open_inexistente_devuelve_null_y_error() {
        let dir = std::ffi::CString::new("/winx/no-such-model-dir").unwrap();
        let h = unsafe { winx_tts_open(dir.as_ptr()) };
        assert!(h.is_null());
        let err = unsafe { std::ffi::CStr::from_ptr(winx_tts_last_error()) };
        assert!(!err.to_bytes().is_empty());
    }
}
