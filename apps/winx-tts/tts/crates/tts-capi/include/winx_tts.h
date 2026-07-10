/* SPDX-License-Identifier: MPL-2.0 */
/* Copyright (c) 2026 WinX OS Project Contributors */
/*
 * winx_tts.h — ABI C estable de libwinx_tts.so (motor TTS VITS en Rust/candle).
 *
 * El motor reusa Coqui (MPL-2.0): se distribuye como .so cargada en runtime
 * (dlopen), aislada del binario MIT que la consume (winx-speechd). Ver ADR-0004
 * y ROADMAP W6.
 *
 * Uso tipico:
 *   WinxTts *h = winx_tts_open("/usr/share/winx/voices/es_ES-mls-medium");
 *   float *pcm; size_t n; uint32_t rate;
 *   if (winx_tts_synthesize(h, "Hola", 1.0f, 0.667f, 1.0f, -1, 0,
 *                           &pcm, &n, &rate) == 0) {
 *       // ... reproducir pcm[0..n] a `rate` Hz (f32, mono, [-1,1]) ...
 *       winx_tts_free_buffer(pcm, n);
 *   } else {
 *       fprintf(stderr, "%s\n", winx_tts_last_error());
 *   }
 *   winx_tts_close(h);
 */
#ifndef WINX_TTS_H
#define WINX_TTS_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Handle opaco de un modelo cargado. */
typedef struct WinxTts WinxTts;

/* Version de la ABI (incrementar ante cambios incompatibles). */
#define WINX_TTS_ABI_VERSION 1
uint32_t winx_tts_abi_version(void);

/*
 * Carga un modelo desde `model_dir` (config.json + model.safetensors [+ vocab.json]).
 * Devuelve NULL si falla; el motivo se obtiene con winx_tts_last_error().
 */
WinxTts *winx_tts_open(const char *model_dir);

/*
 * Sintetiza `text` a PCM f32 mono.
 *
 *   length_scale  >1 = mas lento (rate).            (1.0 por defecto)
 *   noise_scale   ruido del prior.                  (0.667 por defecto)
 *   pitch         multiplicador de tono (>1 = agudo). (1.0 = sin cambio)
 *   speaker_id    id de hablante; -1 = single-speaker.
 *   seed          semilla del muestreo (reproducible).
 *
 * En exito devuelve 0 y rellena *out_samples (buffer asignado por la lib,
 * liberar con winx_tts_free_buffer), *out_len (numero de muestras) y
 * *out_rate (Hz). En error devuelve != 0 (ver winx_tts_last_error()).
 */
int winx_tts_synthesize(WinxTts *h, const char *text,
                        float length_scale, float noise_scale, float pitch,
                        int32_t speaker_id, uint64_t seed,
                        float **out_samples, size_t *out_len, uint32_t *out_rate);

/* Libera un buffer devuelto por winx_tts_synthesize. */
void winx_tts_free_buffer(float *samples, size_t len);

/* Libera el modelo. */
void winx_tts_close(WinxTts *h);

/*
 * Ultimo error del hilo actual (cadena NUL-terminada, valida hasta la
 * siguiente llamada a la lib en este hilo). Nunca NULL.
 */
const char *winx_tts_last_error(void);

#ifdef __cplusplus
} /* extern "C" */
#endif

#endif /* WINX_TTS_H */
