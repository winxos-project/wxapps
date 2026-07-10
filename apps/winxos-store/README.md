# winxos-store

**Tier 3** · TypeScript/Bun · `.wxapp`

Daemon que expone el WinX Store como servidor JSON-RPC 2.0 sobre Unix socket
(`/run/winx/store.sock`). Delega operaciones de paquetes locales a `winxos-pkg`.

## Métodos RPC

| Método               | Params                | Resultado          | Estado       |
|----------------------|-----------------------|--------------------|--------------|
| `store.list`         | —                     | `PackageEntry[]`   | ✅ Phase 9    |
| `store.install_local`| `{ path: string }`   | `string`           | ✅ Phase 9    |
| `store.remove`       | `{ name: string }`   | `string`           | ✅ Phase 9    |
| `store.search`       | `{ query: string }`  | `PackageEntry[]`   | ✅ Phase 9    |
| `store.info`         | —                     | `StoreInfo`        | 🔴 Phase 10   |

## Desarrollo

```bash
bun install
bun run dev
```

## Ejemplo de uso

```bash
# Listar paquetes instalados
echo '{"jsonrpc":"2.0","id":1,"method":"store.list"}' | \
  socat - UNIX-CONNECT:/run/winx/store.sock

# Instalar un .wxpkg local
echo '{"jsonrpc":"2.0","id":2,"method":"store.install_local","params":{"path":"/tmp/vscodium_1.89.1_x86_64.wxpkg"}}' | \
  socat - UNIX-CONNECT:/run/winx/store.sock
```

## Variables de entorno

| Variable          | Default                    | Descripción               |
|-------------------|----------------------------|---------------------------|
| `WINX_STORE_SOCK` | `/run/winx/store.sock`     | Ruta del Unix socket      |
| `WINX_PKG_BIN`    | `winxos-pkg`                 | Ruta al binario winxos-pkg  |
