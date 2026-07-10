# SPDX-License-Identifier: MIT
# Recrea las junctions de resolución en apps/node_modules. Tras la migración a
# @winxos, el SDK público está 100% en SDK/packages/@winxos/*. desktop/theme/shell
# del SCOPE @winxos son fachadas del RUNTIME de winx-jr (la API real, con subpaths);
# el resto resuelve al paquete real del SDK. Idempotente.
# Uso: pwsh apps/tools/winx-junctions.ps1
$ErrorActionPreference = 'Stop'
$nm = 'd:\apps\node_modules'
$WINXJR = 'd:\apps\winx-jr\sdk\packages'
$SDKWXOS = 'd:\apps\SDK\packages\@winxos'

function Link($name, $target) {
  $link = Join-Path $nm $name
  $parent = Split-Path $link -Parent
  if (-not (Test-Path $parent)) { New-Item -ItemType Directory -Force -Path $parent | Out-Null }
  if (Test-Path $link) { try { (Get-Item $link).Delete() } catch { Remove-Item $link -Recurse -Force -EA SilentlyContinue } }
  if (Test-Path $target) { New-Item -ItemType Junction -Path $link -Target $target | Out-Null }
  else { "  ! FALTA target: $target" }
}

$RUNTIME = 'desktop', 'theme', 'shell'
# @winxos/{desktop,theme,shell} → runtime winx-jr (API real con subpaths).
foreach ($n in $RUNTIME) { Link "@winxos\$n" "$WINXJR\$n" }
# Resto de @winxos/* → paquete real del SDK.
Get-ChildItem $SDKWXOS -Directory | Where-Object { $RUNTIME -notcontains $_.Name } | ForEach-Object { Link "@winxos\$($_.Name)" $_.FullName }
# @winx/{desktop,shell,theme} legacy → winx-jr (winx-jr y consumidores legacy).
foreach ($n in $RUNTIME) { Link "@winx\$n" "$WINXJR\$n" }
"junctions OK"
