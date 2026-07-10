//! Decoder / vocoder integrado: generador **HiFi-GAN**.
//!
//! Mapea a `TTS/vocoder/models/hifigan_generator.py::HifiganGenerator`.
//! Convierte el latente `z` (`[B, inter_channels, T]`) en waveform (`[B, 1, n_samples]`)
//! con upsampling transpuesto + ResBlocks (Multi-Receptive-Field).
//!
//! ⚠️ **DRAFT (ROADMAP Fase 4.5) — NO VERIFICADO** contra la API de candle.

use candle_core::{Result, Tensor};
use candle_nn::{
    conv1d, conv_transpose1d, Conv1d, Conv1dConfig, ConvTranspose1d, ConvTranspose1dConfig,
    Module, VarBuilder,
};
use tts_core::config::VitsArgs;

use crate::layers::{conv1d_1x1, leaky_relu};

const LRELU: f64 = 0.1;

/// ResBlock tipo 1 de HiFi-GAN: pares de convs dilatadas con conexión residual.
struct ResBlock {
    convs1: Vec<Conv1d>,
    convs2: Vec<Conv1d>,
}

impl ResBlock {
    fn load(vb: VarBuilder, channels: usize, kernel: usize, dilations: &[usize]) -> Result<Self> {
        let mut convs1 = Vec::with_capacity(dilations.len());
        let mut convs2 = Vec::with_capacity(dilations.len());
        for (j, &d) in dilations.iter().enumerate() {
            convs1.push(conv1d(
                channels,
                channels,
                kernel,
                Conv1dConfig {
                    padding: (kernel - 1) * d / 2,
                    dilation: d,
                    ..Default::default()
                },
                vb.pp(format!("convs1.{j}")),
            )?);
            convs2.push(conv1d(
                channels,
                channels,
                kernel,
                Conv1dConfig {
                    padding: (kernel - 1) / 2,
                    dilation: 1,
                    ..Default::default()
                },
                vb.pp(format!("convs2.{j}")),
            )?);
        }
        Ok(Self { convs1, convs2 })
    }

    fn forward(&self, x: &Tensor) -> Result<Tensor> {
        let mut x = x.clone();
        for (c1, c2) in self.convs1.iter().zip(&self.convs2) {
            let xt = leaky_relu(&x, LRELU)?;
            let xt = c1.forward(&xt)?;
            let xt = leaky_relu(&xt, LRELU)?;
            let xt = c2.forward(&xt)?;
            x = (x + xt)?;
        }
        Ok(x)
    }
}

pub struct HifiGanGenerator {
    conv_pre: Conv1d,
    ups: Vec<ConvTranspose1d>,
    resblocks: Vec<ResBlock>,
    conv_post: Conv1d,
    cond: Option<Conv1d>,
    num_kernels: usize,
    num_upsamples: usize,
}

impl HifiGanGenerator {
    pub fn load(vb: VarBuilder, cfg: &VitsArgs) -> Result<Self> {
        let init = cfg.upsample_initial_channel;
        let num_upsamples = cfg.upsample_rates.len();
        let num_kernels = cfg.resblock_kernel_sizes.len();

        let conv_pre = conv1d(
            cfg.inter_channels,
            init,
            7,
            Conv1dConfig {
                padding: 3,
                ..Default::default()
            },
            vb.pp("conv_pre"),
        )?;

        let mut ups = Vec::with_capacity(num_upsamples);
        for i in 0..num_upsamples {
            let rate = cfg.upsample_rates[i];
            let k = cfg.upsample_kernel_sizes[i];
            let in_c = init / 2usize.pow(i as u32);
            let out_c = init / 2usize.pow((i + 1) as u32);
            ups.push(conv_transpose1d(
                in_c,
                out_c,
                k,
                ConvTranspose1dConfig {
                    padding: (k - rate) / 2,
                    output_padding: 0,
                    stride: rate,
                    dilation: 1,
                    groups: 1,
                },
                vb.pp(format!("ups.{i}")),
            )?);
        }

        let mut resblocks = Vec::with_capacity(num_upsamples * num_kernels);
        for i in 0..num_upsamples {
            let ch = init / 2usize.pow((i + 1) as u32);
            for j in 0..num_kernels {
                let idx = i * num_kernels + j;
                resblocks.push(ResBlock::load(
                    vb.pp(format!("resblocks.{idx}")),
                    ch,
                    cfg.resblock_kernel_sizes[j],
                    &cfg.resblock_dilation_sizes[j],
                )?);
            }
        }

        let ch_final = init / 2usize.pow(num_upsamples as u32);
        let conv_post = conv1d(
            ch_final,
            1,
            7,
            Conv1dConfig {
                padding: 3,
                ..Default::default()
            },
            vb.pp("conv_post"),
        )?;
        let cond = if cfg.speaker_embedding_channels > 0 {
            Some(conv1d_1x1(cfg.speaker_embedding_channels, init, vb.pp("cond"))?)
        } else {
            None
        };

        Ok(Self {
            conv_pre,
            ups,
            resblocks,
            conv_post,
            cond,
            num_kernels,
            num_upsamples,
        })
    }

    /// `x`: `[B, inter_channels, T]`. Devuelve `[B, 1, n_samples]` en [-1, 1].
    pub fn forward(&self, x: &Tensor, g: Option<&Tensor>) -> Result<Tensor> {
        let mut x = self.conv_pre.forward(x)?;
        if let (Some(cond), Some(g)) = (&self.cond, g) {
            x = x.broadcast_add(&cond.forward(g)?)?;
        }
        for i in 0..self.num_upsamples {
            x = leaky_relu(&x, LRELU)?;
            x = self.ups[i].forward(&x)?;
            // MRF: media de los `num_kernels` resblocks.
            let mut xs: Option<Tensor> = None;
            for j in 0..self.num_kernels {
                let r = self.resblocks[i * self.num_kernels + j].forward(&x)?;
                xs = Some(match xs {
                    Some(acc) => (acc + r)?,
                    None => r,
                });
            }
            x = (xs.expect("num_kernels >= 1") / self.num_kernels as f64)?;
        }
        x = leaky_relu(&x, LRELU)?;
        x = self.conv_post.forward(&x)?;
        x.tanh()
    }
}
