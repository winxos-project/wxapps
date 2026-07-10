// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * @winx/speech — STT/TTS client for winx-jr apps.
 *
 * Connects to winx-speechd (/run/winx/speech.sock) and provides
 * simple async APIs for speech recognition and synthesis.
 *
 * Re-exports VoiceBridge from jarwinx-shell as a standalone package.
 */

export { VoiceBridge } from "../../../jarwinx-shell/src/voice_bridge.ts";
export type { VoiceBridgeOptions, SttResult } from "../../../jarwinx-shell/src/voice_bridge.ts";

import { VoiceBridge } from "../../../jarwinx-shell/src/voice_bridge.ts";

let _default: VoiceBridge | null = null;

/** Get a pre-connected VoiceBridge using the default socket path. */
export async function getDefaultVoiceBridge(): Promise<VoiceBridge> {
  if (!_default) {
    _default = new VoiceBridge({
      socketPath: process.env["SPEECH_SOCKET"] ?? "/run/winx/speech.sock",
    });
    await _default.connect();
  }
  return _default;
}
