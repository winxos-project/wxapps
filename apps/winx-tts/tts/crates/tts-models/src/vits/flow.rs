//! Flow normalizador: `ResidualCouplingBlocks` (acoplamientos afines *mean-only* con
//! WaveNet), usado en **reversa** en inferencia: `z = flow.reverse(z_p)`.
//!
//! Mapea a `TTS/tts/layers/vits/networks.py::ResidualCouplingBlocks` y
//! `TTS/tts/layers/generic/wavenet.py::WN`.
//!
//! ⚠️ **DRAFT (ROADMAP Fase 4.4) — NO VERIFICADO** contra la API de candle.

use candle_core::{Result, Tensor};
use candle_nn::{Conv1d, Module, VarBuilder};
use tts_core::config::VitsArgs;

use crate::layers::{conv1d_1x1, WaveNet};

/// Una capa de acoplamiento residual (afín *mean-only* en VITS).
struct ResidualCouplingLayer {
    pre: Conv1d,  // half -> hidden
    enc: WaveNet, // WN condicionado por hablante
    post: Conv1d, // hidden -> half (solo media; logs = 0)
    half_channels: usize,
}

impl ResidualCouplingLayer {
    fn load(
        vb: VarBuilder,
        channels: usize,
        hidden: usize,
        kernel_size: usize,
        dilation_rate: usize,
        n_layers: usize,
        gin: usize,
    ) -> Result<Self> {
        let half = channels / 2;
        let pre = conv1d_1x1(half, hidden, vb.pp("pre"))?;
        let enc = WaveNet::load(vb.pp("enc"), hidden, kernel_size, dilation_rate, n_layers, gin)?;
        let post = conv1d_1x1(hidden, half, vb.pp("post"))?; // mean_only
        Ok(Self {
            pre,
            enc,
            post,
            half_channels: half,
        })
    }

    /// Inversa del acoplamiento (con `logs = 0`, mean-only):
    /// `forward:  x1 = m + x1`  →  `reverse:  x1 = (x1 - m) * mask`.
    fn reverse(&self, x: &Tensor, x_mask: &Tensor, g: Option<&Tensor>) -> Result<Tensor> {
        let x0 = x.narrow(1, 0, self.half_channels)?;
        let x1 = x.narrow(1, self.half_channels, self.half_channels)?;
        let h = self.pre.forward(&x0)?.broadcast_mul(x_mask)?;
        let h = self.enc.forward(&h, x_mask, g)?;
        let m = self.post.forward(&h)?; // media [B, half, T]
        let x1 = (x1 - m)?.broadcast_mul(x_mask)?;
        Tensor::cat(&[&x0, &x1], 1)
    }
}

/// Pila de `n_flows` acoplamientos intercalados con `Flip` (sin parámetros).
pub struct ResidualCouplingBlocks {
    flows: Vec<ResidualCouplingLayer>,
}

impl ResidualCouplingBlocks {
    pub fn load(vb: VarBuilder, cfg: &VitsArgs) -> Result<Self> {
        let channels = cfg.inter_channels;
        let hidden = cfg.hidden_channels;
        let gin = cfg.speaker_embedding_channels;
        let mut flows = Vec::with_capacity(cfg.n_flows);
        for i in 0..cfg.n_flows {
            // En Coqui los pesos del coupling i viven en `flows.{2*i}` (los impares son Flip).
            flows.push(ResidualCouplingLayer::load(
                vb.pp(format!("flows.{}", 2 * i)),
                channels,
                hidden,
                cfg.kernel_size,
                cfg.dilation_rate,
                cfg.n_layers_flow,
                gin,
            )?);
        }
        Ok(Self { flows })
    }

    /// `x`: `[B, inter_channels, T]`. Recorre las capas en orden inverso aplicando, por
    /// paso, `Flip` (invertir canales) y la inversa del acoplamiento.
    pub fn reverse(&self, x: &Tensor, x_mask: &Tensor, g: Option<&Tensor>) -> Result<Tensor> {
        let mut x = x.clone();
        for layer in self.flows.iter().rev() {
            x = flip_channels(&x)?;
            x = layer.reverse(&x, x_mask, g)?;
        }
        Ok(x)
    }
}

/// `Flip`: invierte el eje de canales (dim 1). Su inversa es ella misma.
fn flip_channels(x: &Tensor) -> Result<Tensor> {
    let c = x.dim(1)?;
    let idx: Vec<u32> = (0..c as u32).rev().collect();
    let idx = Tensor::new(idx.as_slice(), x.device())?;
    x.index_select(&idx, 1)
}
