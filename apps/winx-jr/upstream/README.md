# winx-jr/upstream/

Submódulo git apuntando a `oven-sh/bun`.

## Setup

```bash
git submodule add --depth 1 https://github.com/oven-sh/bun upstream
git submodule update --init upstream
```

O usar el repo clonado en `repos/bun/`:

```bash
# Si repos/bun fue descargado con fetch-phase8:
ln -s ../../../repos/bun upstream
```

## Versión pinneada

Bun **v1.1.x** (estable). La versión exacta se fija en `.gitmodules`.

## Aplicar parches WinX

```bash
cd upstream
git am ../patches/*.patch
```

## Reverter parches (para upstream sync)

```bash
cd upstream
git am --abort   # si hay conflicto en curso
git reset --hard origin/main
```

Ver política de sync en [11_UpstreamSyncPolicy.md](../../../docs/11_UpstreamSyncPolicy.md).
