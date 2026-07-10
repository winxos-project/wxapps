//! Núcleo numérico de la inferencia VITS **independiente de candle** (std puro):
//! duraciones, alineación monotónica (`generate_path`) y muestreo gaussiano
//! reproducible. Es la parte más delicada del pipeline y la única verificable en este
//! host con `rustc --emit=metadata`; las capas-tensor (candle) la consumen para
//! construir los `Tensor` correspondientes.
//!
//! Mapea a `TTS/tts/models/vits.py` (cálculo de `w_ceil`, `generate_path`, muestreo
//! de `z_p`).

/// Duraciones enteras por token a partir de las log-duraciones del predictor.
///
/// Coqui: `w_ceil = ceil(exp(logw) * length_scale)`, con mínimo de 1 frame por token.
pub fn durations_from_logw(log_w: &[f32], length_scale: f32) -> Vec<usize> {
    log_w
        .iter()
        .map(|&lw| {
            let d = (lw.exp() * length_scale).ceil();
            if d.is_finite() && d >= 1.0 {
                d as usize
            } else {
                1
            }
        })
        .collect()
}

/// Total de frames = suma de duraciones.
pub fn total_frames(durations: &[usize]) -> usize {
    durations.iter().sum()
}

/// Matriz de **alineación monotónica** `path` de forma `[T_text, T_frames]` (row-major),
/// con `path[i, j] = 1.0` si el frame `j` pertenece al token `i`.
///
/// Equivale a `generate_path` de Coqui: cada token ocupa un bloque **contiguo** de
/// `durations[i]` frames. Con ella, el length-regulator es `m_p_frames = path^T · m_p_text`.
/// Devuelve `(t_text, t_frames, datos)`.
pub fn generate_path(durations: &[usize]) -> (usize, usize, Vec<f32>) {
    let t_text = durations.len();
    let t_frames = total_frames(durations);
    let mut path = vec![0.0f32; t_text * t_frames];
    let mut col = 0usize;
    for (i, &d) in durations.iter().enumerate() {
        for j in col..col + d {
            path[i * t_frames + j] = 1.0;
        }
        col += d;
    }
    (t_text, t_frames, path)
}

/// PRNG **SplitMix64** — determinista y portable (para el muestreo de `noise_scale`).
///
/// NB: NO reproduce bit-a-bit `torch.randn` (Mersenne/Philox); da resultados
/// **reproducibles por semilla**, suficiente para uso normal. La paridad exacta con
/// Coqui (replicar su RNG) es trabajo de la Fase 6.
#[derive(Debug, Clone)]
pub struct SplitMix64 {
    state: u64,
}

impl SplitMix64 {
    pub fn new(seed: u64) -> Self {
        Self { state: seed }
    }

    pub fn next_u64(&mut self) -> u64 {
        self.state = self.state.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.state;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// `f64` uniforme en `[0, 1)` (53 bits de mantisa).
    pub fn next_f64(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 * (1.0 / (1u64 << 53) as f64)
    }
}

/// `n` muestras gaussianas N(0,1) **reproducibles** (Box–Muller) a partir de `seed`.
/// Para `z_p = m_p + noise * exp(logs_p) * noise_scale`.
pub fn gaussian_noise(seed: u64, n: usize) -> Vec<f32> {
    use std::f64::consts::PI;
    let mut rng = SplitMix64::new(seed);
    let mut out = Vec::with_capacity(n);
    while out.len() < n {
        let u1 = 1.0 - rng.next_f64(); // (0,1] para evitar ln(0)
        let u2 = rng.next_f64();
        let r = (-2.0 * u1.ln()).sqrt();
        out.push((r * (2.0 * PI * u2).cos()) as f32);
        if out.len() < n {
            out.push((r * (2.0 * PI * u2).sin()) as f32);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn durations_round_up_and_min_one() {
        // exp(0)=1 → 1 ; exp(ln3)=3 → 3
        assert_eq!(durations_from_logw(&[0.0, 3.0_f32.ln(), 3.0_f32.ln()], 1.0), vec![1, 3, 3]);
        // escala 1.5 → ceil(3*1.5)=5
        assert_eq!(durations_from_logw(&[3.0_f32.ln()], 1.5), vec![5]);
        // muy negativo → mínimo 1
        assert_eq!(durations_from_logw(&[-100.0], 1.0), vec![1]);
    }

    #[test]
    fn path_is_monotonic_contiguous_blocks() {
        let (t_text, t_frames, p) = generate_path(&[2, 1, 3]);
        assert_eq!((t_text, t_frames), (3, 6));
        let row = |i: usize| p[i * t_frames..(i + 1) * t_frames].to_vec();
        assert_eq!(row(0), vec![1.0, 1.0, 0.0, 0.0, 0.0, 0.0]);
        assert_eq!(row(1), vec![0.0, 0.0, 1.0, 0.0, 0.0, 0.0]);
        assert_eq!(row(2), vec![0.0, 0.0, 0.0, 1.0, 1.0, 1.0]);
        // cada frame pertenece a exactamente un token (suma por columna = 1)
        for j in 0..t_frames {
            let s: f32 = (0..t_text).map(|i| p[i * t_frames + j]).sum();
            assert_eq!(s, 1.0);
        }
    }

    #[test]
    fn gaussian_reproducible_and_centered() {
        let a = gaussian_noise(42, 2000);
        assert_eq!(a, gaussian_noise(42, 2000)); // misma semilla → misma secuencia
        assert_ne!(a, gaussian_noise(43, 2000));
        assert_eq!(a.len(), 2000);
        let mean: f32 = a.iter().sum::<f32>() / a.len() as f32;
        assert!(mean.abs() < 0.1, "media {mean} fuera de rango");
    }
}
