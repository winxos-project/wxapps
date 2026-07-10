//! Text Encoder de VITS (transformer de Glow-TTS).
//!
//! Mapea a `TTS/tts/layers/vits/networks.py::TextEncoder` y
//! `TTS/tts/layers/glow_tts/transformer.py`.
//!
//! Entrada: IDs `[B, T]`. Salida: `(x, m_p, logs_p, x_mask)` con `x` el hidden del
//! encoder (lo consume el duration predictor) y `m_p`/`logs_p` `[B, inter_channels, T]`.
//!
//! ⚠️ **DRAFT (ROADMAP Fase 4.2) — NO VERIFICADO** contra la API de candle.
//! Simplificación: atención multi-cabeza estándar **sin embeddings de posición
//! relativa** (Glow-TTS los usa; para paridad exacta hay que añadirlos — TODO 4.2b).

use candle_core::{DType, Result, Tensor, D};
use candle_nn::{layer_norm, Conv1d, LayerNorm, Module, VarBuilder};
use tts_core::config::VitsArgs;

use crate::layers::{conv1d_1x1, conv1d_same};

/// `LayerNorm` sobre el eje de canales para `[B, C, T]`.
fn channel_layer_norm(ln: &LayerNorm, x: &Tensor) -> Result<Tensor> {
    let x = x.transpose(1, 2)?.contiguous()?;
    let x = ln.forward(&x)?;
    x.transpose(1, 2)?.contiguous()
}

/// Atención multi-cabeza (self-attention) sobre `[B, C, T]`.
struct MultiHeadAttention {
    conv_q: Conv1d,
    conv_k: Conv1d,
    conv_v: Conv1d,
    conv_o: Conv1d,
    n_heads: usize,
}

impl MultiHeadAttention {
    fn load(vb: VarBuilder, channels: usize, n_heads: usize) -> Result<Self> {
        Ok(Self {
            conv_q: conv1d_1x1(channels, channels, vb.pp("conv_q"))?,
            conv_k: conv1d_1x1(channels, channels, vb.pp("conv_k"))?,
            conv_v: conv1d_1x1(channels, channels, vb.pp("conv_v"))?,
            conv_o: conv1d_1x1(channels, channels, vb.pp("conv_o"))?,
            n_heads,
        })
    }

    fn forward(&self, x: &Tensor) -> Result<Tensor> {
        let (b, c, t) = x.dims3()?;
        let hd = c / self.n_heads;
        // [B, C, T] -> [B, n_heads, T, hd]
        let split = |t_in: Tensor| -> Result<Tensor> {
            t_in.reshape((b, self.n_heads, hd, t))?.transpose(2, 3)?.contiguous()
        };
        let q = split(self.conv_q.forward(x)?)?;
        let k = split(self.conv_k.forward(x)?)?;
        let v = split(self.conv_v.forward(x)?)?;
        let scale = (hd as f64).sqrt();
        // scores [B, nh, T, T]
        let scores = (q.matmul(&k.transpose(2, 3)?.contiguous()?)? / scale)?;
        // TODO 4.2b: sumar logits de posición relativa antes del softmax.
        let attn = candle_nn::ops::softmax(&scores, D::Minus1)?;
        let out = attn.matmul(&v)?; // [B, nh, T, hd]
        let out = out.transpose(2, 3)?.contiguous()?.reshape((b, c, t))?; // [B, C, T]
        self.conv_o.forward(&out)
    }
}

/// FFN convolucional (kernel 3) del encoder.
struct Ffn {
    conv_1: Conv1d,
    conv_2: Conv1d,
}

impl Ffn {
    fn load(vb: VarBuilder, channels: usize, filter: usize, kernel: usize) -> Result<Self> {
        Ok(Self {
            conv_1: conv1d_same(channels, filter, kernel, 1, vb.pp("conv_1"))?,
            conv_2: conv1d_same(filter, channels, kernel, 1, vb.pp("conv_2"))?,
        })
    }

    fn forward(&self, x: &Tensor) -> Result<Tensor> {
        let h = self.conv_1.forward(x)?.relu()?;
        self.conv_2.forward(&h)
    }
}

struct EncoderLayer {
    attn: MultiHeadAttention,
    norm1: LayerNorm,
    ffn: Ffn,
    norm2: LayerNorm,
}

pub struct TextEncoder {
    emb: candle_nn::Embedding,
    layers: Vec<EncoderLayer>,
    proj: Conv1d, // hidden -> 2*inter (m_p, logs_p)
    hidden_channels: usize,
    inter_channels: usize,
}

impl TextEncoder {
    pub fn load(vb: VarBuilder, cfg: &VitsArgs) -> Result<Self> {
        let emb = candle_nn::embedding(cfg.num_chars, cfg.hidden_channels, vb.pp("emb"))?;
        let enc = vb.pp("encoder");
        let mut layers = Vec::with_capacity(cfg.num_layers);
        for i in 0..cfg.num_layers {
            layers.push(EncoderLayer {
                attn: MultiHeadAttention::load(
                    enc.pp("attn_layers").pp(i),
                    cfg.hidden_channels,
                    cfg.num_heads,
                )?,
                norm1: layer_norm(cfg.hidden_channels, 1e-5, enc.pp("norm_layers_1").pp(i))?,
                ffn: Ffn::load(enc.pp("ffn_layers").pp(i), cfg.hidden_channels, cfg.filter_channels, 3)?,
                norm2: layer_norm(cfg.hidden_channels, 1e-5, enc.pp("norm_layers_2").pp(i))?,
            });
        }
        let proj = conv1d_1x1(cfg.hidden_channels, 2 * cfg.inter_channels, vb.pp("proj"))?;
        Ok(Self {
            emb,
            layers,
            proj,
            hidden_channels: cfg.hidden_channels,
            inter_channels: cfg.inter_channels,
        })
    }

    /// `x`: `[B, T]` (i64). Devuelve `(x_hidden, m_p, logs_p, x_mask)`.
    pub fn forward(
        &self,
        x: &Tensor,
        _g: Option<&Tensor>,
    ) -> Result<(Tensor, Tensor, Tensor, Tensor)> {
        let (b, t) = x.dims2()?;
        let ids = x.to_dtype(DType::U32)?;
        // [B, T, hidden] * sqrt(hidden)
        let h = (self.emb.forward(&ids)? * (self.hidden_channels as f64).sqrt())?;
        let mut h = h.transpose(1, 2)?.contiguous()?; // [B, hidden, T]
        // máscara de unos (inferencia de frase completa, sin padding).
        let x_mask = Tensor::ones((b, 1, t), DType::F32, x.device())?;
        for l in &self.layers {
            let y = l.attn.forward(&h)?;
            h = channel_layer_norm(&l.norm1, &(h + y)?)?;
            let y = l.ffn.forward(&h)?;
            h = channel_layer_norm(&l.norm2, &(h + y)?)?;
            h = h.broadcast_mul(&x_mask)?;
        }
        let stats = self.proj.forward(&h)?.broadcast_mul(&x_mask)?; // [B, 2*inter, T]
        let m_p = stats.narrow(1, 0, self.inter_channels)?;
        let logs_p = stats.narrow(1, self.inter_channels, self.inter_channels)?;
        Ok((h, m_p, logs_p, x_mask))
    }
}
