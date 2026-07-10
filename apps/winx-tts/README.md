Proyecto WinX TTS

Motor TTS neural en Rust ⭐⭐⭐

Estado: Hoy `winx-speech` (Tier 3) da TTS **out-of-box con espeak-ng** desde el primer arranque, **sin requerir ningún modelo**. Las voces neuronales (**binario Piper** upstream) son un extra **opcional** para mayor calidad, no un requisito.  
Propuesta: desarrollar un **motor TTS neural propio en Rust** (`winx-tts`, integrado en `winx-speech`) para tener **soberanía total** sobre la pila de voz — voces, idiomas, latencia y formato — sin depender de un binario opaco. Licencia MIT.

**Fuentes de referencia** (NO se empaquetan; guían nuestro código — ver [06_Fuentes_OSS §4.2](06_Fuentes_OSS.md)):

- **Piper** (MIT) — runtime ligero y formato de modelo VITS/ONNX, fonemización.
- **Coqui TTS — fork [`jnavarroc/TTS`](https://github.com/jnavarroc/TTS)** (MPL 2.0) — arquitecturas VITS/Glow-TTS/Tacotron2, vocoders, voice cloning y pipeline de entrenamiento/fine-tuning.
- TTS - en tts/ tenemos un inicio de port de coqui a rust

Diseño: inferencia local con **ONNX Runtime (`ort`) / `tract` / `candle`**; fonemizador propio o vía eSpeak-ng; salida por **PipeWire**; modelos de voz como `.wxpkg` opcionales. Multi-arch x86-64 + aarch64. 100% local, cero red.  
Integración ALIA: tool AKI `speech.tts` (ya existe) → respuestas habladas de JarWinX/ALIA y narración en JarWinX Meet.  


**ROADMAP**: ver [ROADMAP.md](ROADMAP.md) — transformación del código a Rust (**bloque E**, motor:
detalle en [tts/ROADMAP.md](tts/ROADMAP.md)) + **integración WinX OS** (**bloque W**: winx-speech,
tool AKI `speech.tts`, PipeWire, voces `.wxpkg`, multi-arch, licencia MPL/MIT).



Tareas:

- [ ] Inferencia VITS en Rust (cargar modelo ONNX compatible Piper) vía `ort`/`tract`/`candle`.
- [ ] Fonemización (es_ES/en_US) propia o adaptador eSpeak-ng.
- [ ] Tool AKI `speech.tts` servida por el motor propio (sustituye el wrapper de Piper).
- [ ] Salida de audio por PipeWire + control de velocidad/tono/voz.
- [ ] Empaquetado de voces como `.wxpkg`; pipeline de fine-tuning (ref. Coqui/`jnavarroc/TTS`).
- [ ] Tests de calidad (MOS) y latencia; paridad multi-arch.