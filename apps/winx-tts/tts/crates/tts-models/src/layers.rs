//! Capas base reutilizables sobre candle.
//!
//! ⚠️ **DRAFT (ROADMAP Fase 4.1) — NO VERIFICADO.** Escrito contra la API de candle 0.8
//! sin poder compilar en este host (candle no construye aquí por la política ASR). Hay
//! que **pulirlo contra el compilador** en un host con build de candle: nombres exactos
//! de `Conv1dConfig`, `candle_nn::ops::*`, broadcasting, etc. pueden requerir ajustes.

use candle_core::{Result, Tensor};
use candle_nn::{conv1d, Conv1d, Conv1dConfig, Module, VarBuilder};

/// LeakyReLU (VITS/HiFi-GAN usan slope 0.1): `max(x, slope*x)`.
pub fn leaky_relu(x: &Tensor, slope: f64) -> Result<Tensor> {
    let pos = x.relu()?;
    let neg = (x.neg()?.relu()? * slope)?;
    pos - neg
}

/// conv1d con padding "same" (k impar): `padding = dilation*(k-1)/2`.
pub fn conv1d_same(
    in_c: usize,
    out_c: usize,
    k: usize,
    dilation: usize,
    vb: VarBuilder,
) -> Result<Conv1d> {
    let cfg = Conv1dConfig {
        padding: dilation * (k - 1) / 2,
        stride: 1,
        dilation,
        groups: 1,
    };
    conv1d(in_c, out_c, k, cfg, vb)
}

/// conv1d 1x1 (proyección de canales).
pub fn conv1d_1x1(in_c: usize, out_c: usize, vb: VarBuilder) -> Result<Conv1d> {
    conv1d(in_c, out_c, 1, Conv1dConfig::default(), vb)
}

/// WaveNet (`WN`): pila de convs dilatadas con activación *gated* y conexiones
/// residual/skip; condicionamiento de hablante opcional. Usado por los coupling del
/// flow y por el SDP. Mapea a `TTS/tts/layers/generic/wavenet.py::WN`.
pub struct WaveNet {
    in_layers: Vec<Conv1d>,
    res_skip_layers: Vec<Conv1d>,
    cond_layer: Option<Conv1d>,
    hidden_channels: usize,
    n_layers: usize,
}

impl WaveNet {
    pub fn load(
        vb: VarBuilder,
        hidden_channels: usize,
        kernel_size: usize,
        dilation_rate: usize,
        n_layers: usize,
        gin_channels: usize,
    ) -> Result<Self> {
        let mut in_layers = Vec::with_capacity(n_layers);
        let mut res_skip_layers = Vec::with_capacity(n_layers);
        for i in 0..n_layers {
            let dilation = dilation_rate.pow(i as u32);
            in_layers.push(conv1d_same(
                hidden_channels,
                2 * hidden_channels,
                kernel_size,
                dilation,
                vb.pp(format!("in_layers.{i}")),
            )?);
            let res_skip_c = if i < n_layers - 1 {
                2 * hidden_channels
            } else {
                hidden_channels
            };
            res_skip_layers.push(conv1d_1x1(
                hidden_channels,
                res_skip_c,
                vb.pp(format!("res_skip_layers.{i}")),
            )?);
        }
        let cond_layer = if gin_channels > 0 {
            Some(conv1d_1x1(
                gin_channels,
                2 * hidden_channels * n_layers,
                vb.pp("cond_layer"),
            )?)
        } else {
            None
        };
        Ok(Self {
            in_layers,
            res_skip_layers,
            cond_layer,
            hidden_channels,
            n_layers,
        })
    }

    /// `x`: `[B, hidden, T]`, `x_mask`: `[B, 1, T]`, `g`: `[B, gin, 1]` opcional.
    pub fn forward(&self, x: &Tensor, x_mask: &Tensor, g: Option<&Tensor>) -> Result<Tensor> {
        let h = self.hidden_channels;
        let h2 = 2 * h;
        let mut output = x.zeros_like()?;
        let mut x = x.clone();

        let g_cond = match (&self.cond_layer, g) {
            (Some(cl), Some(g)) => Some(cl.forward(g)?), // [B, 2*hidden*n_layers, 1]
            _ => None,
        };

        for i in 0..self.n_layers {
            let x_in = self.in_layers[i].forward(&x)?.broadcast_mul(x_mask)?;
            let x_in = if let Some(gc) = &g_cond {
                let g_l = gc.narrow(1, i * h2, h2)?; // cond de esta capa, [B, 2*hidden, 1]
                x_in.broadcast_add(&g_l)?
            } else {
                x_in
            };
            // activación gated: tanh(parte_a) * sigmoid(parte_b)
            let t_act = x_in.narrow(1, 0, h)?.tanh()?;
            let s_act = candle_nn::ops::sigmoid(&x_in.narrow(1, h, h)?)?;
            let acts = (t_act * s_act)?;

            let rs = self.res_skip_layers[i].forward(&acts)?;
            if i < self.n_layers - 1 {
                let res = rs.narrow(1, 0, h)?;
                x = (x + res)?.broadcast_mul(x_mask)?;
                let skip = rs.narrow(1, h, h)?;
                output = (output + skip)?;
            } else {
                output = (output + rs)?;
            }
        }
        output.broadcast_mul(x_mask)
    }
}
