# winx-jr tests

Integration and unit tests for winx-jr patches and bindings.

Run with:

```bash
# Requires winx-jr (Bun fork) built from upstream + patches
bun test
```

## Test categories

| Directory              | What is tested                              |
| ---------------------- | ------------------------------------------- |
| `bindings/`            | @winx/* package stubs (type-level tests)    |
| `patches/`             | Patch application idempotency               |
| `integration/`         | End-to-end: winx-jr + AKI socket + speech   |
