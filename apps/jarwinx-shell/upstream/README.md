# jarwinx-shell/upstream/

This directory is the git submodule for the opencode upstream source.

Set up with:

```bash
git submodule add --depth 1 https://github.com/sst/opencode upstream
git submodule update --init upstream
```

WinX patches are in `../patches/` and applied with:

```bash
cd upstream && git am ../patches/*.patch
```

Upstream version tracked: opencode v0.1.x (pinned in `.gitmodules`).
