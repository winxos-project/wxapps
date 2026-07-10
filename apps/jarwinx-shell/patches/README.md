# jarwinx-shell/patches/

WinX-specific patches applied on top of opencode upstream.

Patches are numbered and applied in order:

| File                                | Description                                         |
| ----------------------------------- | --------------------------------------------------- |
| `0001-winx-aki-integration.patch`   | Add AKI socket client and tool dispatch             |
| `0002-winx-ollama-local-only.patch` | Enforce loopback-only Ollama URL (privacy policy)   |
| `0003-winx-branding.patch`          | Rename "opencode" → "JarWinX Shell" in UI/docs        |

## Patch workflow

```bash
# Generate a new patch from staged changes in upstream/:
cd upstream
git format-patch HEAD~1 --output-directory ../patches/

# Apply all patches to a fresh upstream clone:
cd upstream && git am ../patches/*.patch
```

## Upstream sync policy

See [11_UpstreamSyncPolicy.md](../../docs/11_UpstreamSyncPolicy.md).
Sync frequency: monthly or on security releases.
