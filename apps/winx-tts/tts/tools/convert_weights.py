#!/usr/bin/env python3
"""Convierte un checkpoint VITS de Coqui (.pth) a safetensors para candle.

Que hace:
  1. Carga el checkpoint (torch.load, CPU).
  2. Extrae el state_dict (maneja claves 'model' / 'state_dict' / raw).
  3. Filtra a los submodulos necesarios para INFERENCIA
     (descarta posterior encoder, discriminadores, etc.).
  4. Fusiona weight_norm (g/v -> weight) para simplificar el port en Rust.
  5. Guarda model.safetensors + (opcional) vocab.json + copia config.json.

Uso:
    python tools/convert_weights.py \
        --checkpoint path/al/model.pth \
        --config     path/al/config.json \
        --out-dir    models/vits-ljspeech

Requisitos:  pip install torch safetensors  (ver tools/requirements.txt)

Ver: docs/coqui-mapping.md (convencion de nombres de tensores).
"""

from __future__ import annotations

import argparse
import json
import shutil
from pathlib import Path

# Prefijos de submodulos que SI se usan en inferencia VITS.
KEEP_PREFIXES = (
    "text_encoder.",
    "duration_predictor.",
    "flow.",
    "waveform_decoder.",
    "emb_g.",  # speaker embedding (multi-speaker)
    "emb_l.",  # language embedding (multilingue)
)

# Submodulos solo de entrenamiento (descartar).
DROP_HINTS = (
    "posterior_encoder.",
    "enc_q.",
    "disc",  # discriminadores
)


def load_state_dict(checkpoint_path: Path):
    import torch  # import diferido para que --help funcione sin torch

    ckpt = torch.load(str(checkpoint_path), map_location="cpu", weights_only=False)
    if isinstance(ckpt, dict):
        for key in ("model", "state_dict", "model_state"):
            if key in ckpt and isinstance(ckpt[key], dict):
                return ckpt[key]
        # quiza ya es el propio state_dict
        if all(hasattr(v, "shape") for v in ckpt.values()):
            return ckpt
    raise ValueError("no se pudo localizar el state_dict en el checkpoint")


def wanted(name: str) -> bool:
    if any(h in name for h in DROP_HINTS):
        return False
    return name.startswith(KEEP_PREFIXES)


def fuse_weight_norm(state: dict) -> dict:
    """Fusiona pares weight_norm a un unico 'weight'.

    Soporta el esquema clasico (X.weight_g / X.weight_v) y el de
    parametrizations (X.parametrizations.weight.original0/original1).
    """
    import torch

    out = dict(state)

    # --- esquema clasico: *.weight_g / *.weight_v ---
    g_keys = [k for k in state if k.endswith(".weight_g")]
    for gk in g_keys:
        base = gk[: -len(".weight_g")]
        vk = base + ".weight_v"
        if vk not in state:
            continue
        g = state[gk]
        v = state[vk]
        # norma sobre todas las dims excepto la 0 (dim por defecto de weight_norm)
        dims = list(range(1, v.dim()))
        norm_v = v.norm(2, dim=dims, keepdim=True)
        w = g * (v / norm_v)
        out[base + ".weight"] = w
        out.pop(gk, None)
        out.pop(vk, None)

    # --- esquema parametrizations ---
    o0_keys = [k for k in state if k.endswith(".parametrizations.weight.original0")]
    for o0 in o0_keys:
        base = o0[: -len(".parametrizations.weight.original0")]
        o1 = base + ".parametrizations.weight.original1"
        if o1 not in state:
            continue
        g = state[o0]
        v = state[o1]
        dims = list(range(1, v.dim()))
        norm_v = v.norm(2, dim=dims, keepdim=True)
        w = g * (v / norm_v)
        out[base + ".weight"] = w
        out.pop(o0, None)
        out.pop(o1, None)

    return out


def extract_vocab(config: dict):
    """Reproduce el orden por defecto de Coqui: pad + punct + chars + blank.

    DEBE validarse contra el modelo. Si el config no trae 'characters', None.
    """
    chars = config.get("characters")
    if not isinstance(chars, dict):
        return None
    pad = chars.get("pad", "")
    punct = chars.get("punctuations", "")
    letters = chars.get("characters", "")
    blank = chars.get("blank", "")
    vocab = []
    if pad:
        vocab.append(pad)
    vocab.extend(list(punct))
    vocab.extend(list(letters))
    if blank:
        vocab.append(blank)
    return vocab


def main() -> None:
    ap = argparse.ArgumentParser(description="Coqui VITS .pth -> safetensors")
    ap.add_argument("--checkpoint", required=True, type=Path)
    ap.add_argument("--config", required=True, type=Path)
    ap.add_argument("--out-dir", required=True, type=Path)
    ap.add_argument(
        "--keep-all",
        action="store_true",
        help="no filtrar submodulos (exporta todo el state_dict)",
    )
    args = ap.parse_args()

    from safetensors.torch import save_file

    args.out_dir.mkdir(parents=True, exist_ok=True)

    print(f"[1/5] cargando checkpoint: {args.checkpoint}")
    state = load_state_dict(args.checkpoint)
    print(f"      tensores en checkpoint: {len(state)}")

    print("[2/5] fusionando weight_norm")
    state = fuse_weight_norm(state)

    if args.keep_all:
        filtered = state
    else:
        print("[3/5] filtrando a submodulos de inferencia")
        filtered = {k: v for k, v in state.items() if wanted(k)}
    print(f"      tensores exportados: {len(filtered)}")

    # contiguidad + dtype para safetensors
    filtered = {k: v.contiguous() for k, v in filtered.items()}

    out_weights = args.out_dir / "model.safetensors"
    print(f"[4/5] guardando {out_weights}")
    save_file(filtered, str(out_weights))

    # manifiesto de nombres/shapes (ayuda al mapeo en Rust)
    manifest = {k: list(v.shape) for k, v in filtered.items()}
    (args.out_dir / "tensors.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )

    print("[5/5] config.json + vocab.json")
    config = json.loads(args.config.read_text(encoding="utf-8"))
    shutil.copy(args.config, args.out_dir / "config.json")
    vocab = extract_vocab(config)
    if vocab is not None:
        (args.out_dir / "vocab.json").write_text(
            json.dumps(vocab, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(f"      vocab.json: {len(vocab)} tokens (VALIDAR contra el modelo)")
    else:
        print("      sin 'characters' en config: no se genero vocab.json")

    print(f"\nOK -> {args.out_dir}")


if __name__ == "__main__":
    main()
