param([Parameter(Mandatory=$true)][string]$ToolchainRoot)
$ErrorActionPreference = 'Stop'
$gacRoot = Split-Path -Parent $PSScriptRoot
$gacPackage = Get-Content -LiteralPath (Join-Path $gacRoot 'package.json') -Raw | ConvertFrom-Json
$gacVersion = $gacPackage.version
$gacBuilder = Join-Path $ToolchainRoot 'node_modules\electron-builder\out\cli\cli.js'
$gacElectron = Join-Path $ToolchainRoot 'node_modules\electron\dist'
if (-not (Test-Path -LiteralPath $gacBuilder)) { throw 'Electron builder toolchain is missing' }
if (-not (Test-Path -LiteralPath (Join-Path $gacElectron 'electron.exe'))) { throw 'Electron runtime is missing' }
$gacOutput = Join-Path $gacRoot ('dist-desktop\v' + $gacVersion.Replace('.', '_'))
if (Test-Path -LiteralPath $gacOutput) { throw ('KEEP-FOREVER: build directory already exists: ' + $gacOutput) }
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
$env:ELECTRON_BUILDER_CACHE = Join-Path $gacRoot 'tools\.builder-cache'
Push-Location $gacRoot
try {
  & python tools/data_inventory.py
  if ($LASTEXITCODE -ne 0) { throw 'Road data inventory generation failed' }
  & python tools/source_tally.py
  if ($LASTEXITCODE -ne 0) { throw 'Source tally generation failed' }
  & node $gacBuilder --win portable dir --x64 ('--config.electronDist=' + $gacElectron) ('--config.electronVersion=' + $gacPackage.devDependencies.electron) ('--config.directories.output=' + $gacOutput)
  if ($LASTEXITCODE -ne 0) { throw ('Electron build failed: ' + $LASTEXITCODE) }
} finally { Pop-Location }
