# Getting Started with WinX OS

## The desktop

WinX ships its own desktop (Glass Design System): a top panel with the
active app's menus, an application dock and the **JarWinX Orb** (the sphere
in the tray). System apps include: files (jarwinx-files), settings
(winxos-settings), terminal, text editor, calculator, paint and a registry
editor.

- `Super + A` — show/hide JarWinX
- Right-click the Orb — open JarWinX, pause or hide the assistant

## JarWinX — the local AI assistant

JarWinX runs its models ON YOUR MACHINE (local `winx-models` runtime):
nothing you type or say leaves your computer. The model is selected
automatically for your hardware (CPU/GPU/NPU and RAM); change it in
Settings → AI.

The Qwen2.5 models (0.5B / 1.5B, Apache-2.0) are **baked into the ISO**: they
are copied to disk during installation, so there is no initial download and
the Intelligence chat answers with a **real LLM** (not just AIML matching).
Manage models with the `winx-models` CLI:

```bash
winx-models list             # models available on the machine
winx-models pull qwen2.5:1.5b # download an additional model
winx-models default qwen2.5:1.5b # set the default model
```

rc11 status: text chat works; voice mode ("Hola JarWinX") is in testing and
may need manual activation.

## Installing applications

```bash
winxos-pkg search firefox     # searches the Store (and the local index offline)
winxos-pkg install firefox-winx
winxos-pkg list
winxos-pkg remove <name>
```

Every package is signed (minisign) and SHA-256-verified on download. The
production Store (`store.winxos.eu`) goes live with final v1.0; RCs use a
local/mock server.

## Windows (Win32) applications

WinX runs Windows applications through its Win32 subsystem (Wine 11 + native
WinX components). In rc11 this layer is under integration: the verified app
list lives in `docs/COMPAT-WIN32.md` and grows through the RCs.

## Updates

```bash
winxos-update check    # new version? (channels: lts / stable / beta)
winxos-update apply    # installs to the B partition and boots into it
winxos-update rollback # return to the previous version
```

If the system cannot boot after an update it reverts automatically
(panic counter + A/B subvolumes).

## Trouble?

- System logs: `journalctl -b`
- No graphics in a VM: VirtualBox is auto-detected; on other hypervisors try
  the `noapic` kernel parameter
- Security issues: follow `SECURITY.md` (private issue first)
