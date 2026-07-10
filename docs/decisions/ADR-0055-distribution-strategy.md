# ADR-0055: Estrategia de distribución multiplataforma de `winx-runtime`

- **Estado**: aceptado (2026-06-11, aprobación 8.3)
- **Tier afectado**: infra (distribución externa a WinXOS)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-07
- **Documentos relacionados**: [ADR-0051](ADR-0051-winx-runtime-multiplatform.md), [ADR-0045](ADR-0045-reproducible-builds-and-signing.md), [ADR-0044](ADR-0044-store-and-update-server.md), [ADR-0050](ADR-0050-sbom-slsa-attestation.md)

---

## Contexto

`winx-runtime` debe llegar a tres perfiles de usuario muy distintos:

1. **Desarrolladores de apps `.wxapp`** — en Windows, Linux o macOS, quieren instalarlo en segundos y que "simplemente funcione" en su entorno de trabajo.
2. **Usuarios curiosos de WinXOS** — quieren probar apps WinXOS sin instalar un SO nuevo. Expectativa: un clic, sin terminal.
3. **Empresas/organizaciones** — quieren desplegar `winx-runtime` en flota de equipos Windows o Linux de forma gestionada.

Cada perfil usa canales de distribución distintos. Distribuir solo por descarga directa excluye a los perfiles 1 (quieren `brew install`) y 3 (quieren policies empresariales). Distribuir solo por gestores de paquetes excluye el perfil 2 (no saben usar terminal).

**Restricciones:**
- Binarios firmados con la misma clave del proyecto WinXOS (minisign + GPG para repos de paquetes) — ADR-0045.
- Build reproducible: el mismo commit produce el mismo binario en los 3 OS — ADR-0045.
- SBOM (SPDX 2.3 JSON) publicado con cada release — ADR-0050.
- Sin telemetría en el cliente (el canal de actualización puede registrar número de descargas anónimas, sin identificadores).
- El canal WinX Store debe integrarse con `winxos-pkg` sin fricción.

---

## Decisión

### 1. Binario único auto-contenido por plataforma

`winx-runtime` se compila como **binario único** sin instalador (excepto donde el gestor de paquetes requiere un `.deb`/`.exe`):

| Plataforma | Binario | Dependencias en el host |
|------------|---------|-------------------------|
| Windows 10/11 x86-64 | `winx-runtime.exe` | WebView2 (preinstalado Win10+; autofallback) |
| Linux x86-64 | `winx-runtime` | WebKit2GTK (sistema o Flatpak) |
| Linux aarch64 | `winx-runtime-arm64` | WebKit2GTK |
| macOS 13+ x86-64 | `winx-runtime-darwin` | WKWebView (sistema) |
| macOS 13+ arm64 | `winx-runtime-darwin-arm64` | WKWebView (sistema) |

El binario incluye embebido: `winx-jr` (subprocess), `aki-shim`, `registry-emu`, `permissions-ui` (React compilado), `winx-studio` (React compilado). No requiere runtime externo instalado.

**Tamaño objetivo por binario:**

| Plataforma | Fase 1 | Fase 4 (optimizado) |
|------------|--------|---------------------|
| Windows | <60 MB | <40 MB |
| Linux x86-64 | <65 MB | <45 MB |
| macOS arm64 | <55 MB | <35 MB |

### 2. Canales de distribución

#### 2.1 Descarga directa — `get.winxos.eu/runtime`

Endpoint universal que auto-detecta OS y arquitectura:

```bash
# Linux / macOS — instalación en un comando
curl -fsSL https://get.winxos.eu/runtime | sh

# Windows PowerShell
irm https://get.winxos.eu/runtime/install.ps1 | iex
```

El script de instalación:
1. Detecta OS + arch.
2. Descarga el binario correcto de `releases.winxos.eu`.
3. Verifica la firma minisign.
4. Instala en `~/.local/bin/` (Linux/macOS) o `%LOCALAPPDATA%\winx-runtime\` (Windows).
5. Añade al PATH si no está.

Disponible también como descarga manual desde `winxos.eu/runtime` con checksum SHA256 y firma minisig visibles.

#### 2.2 Homebrew Cask — macOS

```bash
brew install --cask winx-runtime
```

Cask en el repositorio oficial `homebrew/cask` (o tap propio `winxos/tap` si el cask oficial tarda):

```ruby
# Casks/winx-runtime.rb
cask "winx-runtime" do
  version "1.0.0"
  sha256 "abc123..."

  url "https://releases.winxos.eu/winx-runtime/#{version}/winx-runtime-darwin-arm64.tar.gz",
      verified: "releases.winxos.eu/winx-runtime/"

  name "WinX Runtime"
  desc "Motor de ejecución multiplataforma de apps WinXOS"
  homepage "https://winxos.eu/runtime"

  binary "winx-runtime"

  zap trash: "~/.config/winx-runtime", "~/.local/share/winx-runtime"
end
```

#### 2.3 winget — Windows

Publicado en el [winget-pkgs](https://github.com/microsoft/winget-pkgs) oficial:

```yaml
# manifests/w/WinXOS/Runtime/1.0.0/WinXOS.Runtime.installer.yaml
PackageIdentifier: WinXOS.Runtime
PackageVersion: 1.0.0
InstallerType: exe
Installers:
  - Architecture: x64
    InstallerUrl: https://releases.winxos.eu/winx-runtime/1.0.0/winx-runtime-windows-x64-setup.exe
    InstallerSha256: abc123...
    Scope: user
```

```bash
# Instalación
winget install WinXOS.Runtime

# Actualización
winget upgrade WinXOS.Runtime
```

#### 2.4 Flatpak — Linux

Publicado en [Flathub](https://flathub.org):

```bash
# Instalación desde Flathub
flatpak install flathub eu.winxos.Runtime

# Ejecución
flatpak run eu.winxos.Runtime
```

El Flatpak bundlea WebKit2GTK (sin dependencia del sistema). Ideal para distribuciones que no tienen WebKit2GTK en sus repos o tienen versiones antiguas. App ID: `eu.winxos.Runtime`.

El Flatpak se construye con `flatpak-builder` desde el mismo binario Rust. No es una build separada — el mismo binario compilado en CI se empaqueta en el Flatpak.

#### 2.5 Repositorios APT y RPM — Linux

```bash
# Debian / Ubuntu
curl -fsSL https://packages.winxos.eu/gpg | sudo apt-key add -
echo "deb https://packages.winxos.eu/apt stable main" | sudo tee /etc/apt/sources.list.d/winxos.list
sudo apt update && sudo apt install winx-runtime

# Fedora / RHEL
sudo dnf config-manager --add-repo https://packages.winxos.eu/rpm/winxos.repo
sudo dnf install winx-runtime
```

Los paquetes `.deb` y `.rpm` se generan automáticamente en CI desde el binario compilado usando `cargo-deb` (MIT) y `cargo-rpm` (MIT).

#### 2.6 WinX Store — para usuarios de WinXOS

Para usar `winx-runtime` en WinXOS como entorno de test cruzado (ejecutar apps en un runtime aislado dentro del propio WinXOS):

```bash
winxos-pkg install winx-runtime
```

Publicado en el WinX Store como paquete `winx-runtime.wxpkg`. Tier 4 (addon opcional).

### 3. Pipeline de release — CI/CD

```
git tag v1.0.0
    │
    ▼
GitHub Actions: "release" workflow
    │
    ├── matrix: [ubuntu-latest, windows-latest, macos-latest, macos-arm64]
    │   └── cargo build --release --target <target>
    │       └── Verifica reproducibilidad: sha256 == sha256 de build anterior con mismo commit
    │
    ├── Firma con minisign (clave privada en GitHub Secret)
    │   └── produce: winx-runtime-<plat>.minisig
    │
    ├── Genera SBOM (spdx-sbom-generator, MIT)
    │   └── produce: winx-runtime-<plat>.spdx.json
    │
    ├── Publica en releases.winxos.eu
    │   └── binarios + .minisig + .spdx.json + SHA256SUMS
    │
    ├── Genera .deb + .rpm (cargo-deb, cargo-rpm)
    │   └── Publica en packages.winxos.eu/apt + /rpm
    │
    ├── Genera Flatpak bundle
    │   └── Abre PR en flathub/flathub
    │
    ├── Abre PR en winget-pkgs/homebrew-cask
    │
    └── Publica .wxpkg en WinX Store
```

Todo el pipeline está en el repo `winx-runtime/.github/workflows/release.yml`.

### 4. Auto-update del cliente

`winx-runtime` incluye un updater propio (basado en `self-update` crate, MIT):

- Al arrancar, comprueba `releases.winxos.eu/winx-runtime/latest.json` (opt-in, desactivable).
- Si hay nueva versión: descarga en background, verifica firma minisign, aplica en el próximo arranque.
- Canales: `stable` (default), `beta`, `nightly`.
- Configuración en `~/.config/winx-runtime/settings.toml`:

```toml
[update]
enabled = true          # false para desactivar comprobación
channel = "stable"      # stable | beta | nightly
auto_apply = false      # true = aplica sin preguntar; false = notifica y el usuario decide
```

- Rollback automático: si el nuevo binario falla el health-check (`winx-runtime doctor`), restaura el anterior.

### 5. Verificación de integridad para el usuario

```bash
# El usuario puede verificar cualquier binario descargado
minisign -Vm winx-runtime-linux-x64 -P <clave-publica-winxos>

# Clave pública del proyecto WinXOS (misma que firma .wxpkg en el Store)
# RWS... (publicada en winxos.eu/security y en el repo)
```

La clave pública del proyecto está publicada en:
- `winxos.eu/security` (HTTPS)
- `docs/SECURITY.md` del repo (inmutable por hash de git)
- `winxos.eu/.well-known/minisign.pub` (para verificación automatizada)

---

## Alternativas consideradas

### Alternativa A — Solo descarga directa
- Pros: simple de mantener.
- Contras: excluye usuarios que solo usan gestores de paquetes; no se beneficia de actualizaciones automáticas del gestor; invisible en `brew search`.
- **Descartada como única opción**: se mantiene como canal adicional.

### Alternativa B — Solo Flatpak para Linux
- Pros: sandboxing adicional; sin dependencias del sistema.
- Contras: Flatpak no está instalado en todas las distros (Alpine, Arch sin setup previo); añade overhead de tamaño (~200MB con runtime Flatpak).
- **Complementario**: se ofrece Flatpak + APT/RPM en paralelo.

### Alternativa C — AppImage para Linux
- Pros: portátil, sin instalación.
- Contras: no se actualiza automáticamente; menos integración en el sistema; formato menos estándar que .deb/.rpm para entornos empresariales.
- **Descartada**: cubierto mejor por Flatpak + APT/RPM.

### Alternativa D — MSI installer para Windows
- Pros: familiar para empresas; soporte de Group Policy.
- Contras: complejidad de build; para Fase 1 es innecesario (winget cubre el caso de uso).
- **Aplazado a Fase 4+** si hay demanda empresarial.

---

## Consecuencias

### Positivas
- Un desarrollador macOS instala con `brew install --cask winx-runtime` en <30 segundos.
- Un usuario Windows instala con `winget install WinXOS.Runtime` sin abrir el navegador.
- Un administrador de sistemas Linux despliega en flota con APT/RPM en scripts existentes.
- Todas las instalaciones verifican integridad con la misma clave minisign del proyecto.

### Negativas / riesgos
- **Latencia de publicación en canales de terceros**: Homebrew y Flathub requieren revisión manual (1–7 días). Mitigado con la descarga directa como canal siempre disponible.
- **Mantenimiento de manifests**: cada actualización requiere actualizar 5 manifests (winget, brew, flatpak, APT, RPM). Automatizado en el pipeline de release.
- **WebKit2GTK no preinstalado en algunas distros**: el Flatpak lo bundlea, pero añade ~80 MB. En distros con WebKit2GTK, el binario nativo es mejor. `winx-runtime doctor` detecta esto y recomienda la alternativa.

### Acciones derivadas

- [ ] Registrar `eu.winxos.Runtime` en Flathub (proceso de aplicación)
- [ ] Preparar tap Homebrew `winxos/tap` como canal previo a aprobación en `homebrew/cask`
- [ ] Fork del repo `winget-pkgs` y PR con el manifest de `WinXOS.Runtime`
- [ ] Configurar `releases.winxos.eu` (S3 + CloudFront o equivalente) para alojamiento de binarios
- [ ] Generar y publicar la clave pública minisign del proyecto en `winxos.eu/security`
- [ ] Implementar `winx-runtime doctor` que valide la instalación y WebView disponible
- [ ] Definir el `latest.json` endpoint para el auto-updater

---

## Verificación

- `curl -fsSL https://get.winxos.eu/runtime | sh` instala y ejecuta `winx-runtime doctor` sin errores en ubuntu, macOS arm64 y Windows 11.
- `winget install WinXOS.Runtime` funciona en Windows 10/11 limpio.
- `brew install --cask winx-runtime` funciona en macOS 13+ arm64.
- `flatpak install flathub eu.winxos.Runtime && flatpak run eu.winxos.Runtime doctor` funciona en Ubuntu 24.04 sin WebKit2GTK instalado en el sistema.
- `minisign -Vm winx-runtime-linux-x64 -P <pub>` verifica OK para todos los binarios del release.
- CI de release produce binarios idénticos (SHA256) en dos runs consecutivos con el mismo commit (reproducibilidad).

---

## Referencias

- [ADR-0045: Reproducible builds y signing](ADR-0045-reproducible-builds-and-signing.md)
- [ADR-0050: SBOM y SLSA attestation](ADR-0050-sbom-slsa-attestation.md)
- [ADR-0044: WinX Store Server](ADR-0044-store-and-update-server.md)
- [`cargo-deb`](https://github.com/kornelski/cargo-deb) (MIT)
- [`self-update` crate](https://github.com/jaemk/self_update) (MIT)
- [Flatpak builder](https://docs.flatpak.org/en/latest/flatpak-builder.html)
- [winget-pkgs contributing guide](https://github.com/microsoft/winget-pkgs/blob/master/CONTRIBUTING.md)
