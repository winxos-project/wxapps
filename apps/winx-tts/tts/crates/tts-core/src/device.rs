//! Seleccion de dispositivo de computo para candle.

use candle_core::Device;

use crate::error::Result;

/// Dispositivo objetivo solicitado por el usuario.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum DeviceKind {
    #[default]
    Cpu,
    /// GPU CUDA (requiere feature `cuda` en candle).
    Cuda,
    /// GPU Metal en macOS (requiere feature `metal` en candle).
    Metal,
}

impl DeviceKind {
    /// Resuelve a un `Device` de candle. CUDA/Metal usan el dispositivo 0.
    pub fn resolve(self) -> Result<Device> {
        let dev = match self {
            DeviceKind::Cpu => Device::Cpu,
            DeviceKind::Cuda => Device::new_cuda(0)?,
            DeviceKind::Metal => Device::new_metal(0)?,
        };
        Ok(dev)
    }
}
