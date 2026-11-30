<#
  build_web.ps1 — compile the native C renderer to WebAssembly + WebGL2.

  This is the answer to "UE5-class 3D in the browser, in compiled C/C++, that
  itch will swallow". Unreal cannot do it (see NATIVE_WASM_3D_PLAYBOOK.md), so
  the whole renderer is C, compiled by clang through Emscripten, driving WebGL2
  through sokol_gfx with no JavaScript engine in between.

  aid_kernel.c — the same file UE5 compiles natively — is compiled straight in.

  Prereqs, both installed by tools/native/setup_toolchain.ps1:
    Emscripten SDK  D:\toolchains\emsdk
    sokol + friends tools/native/third_party  (single-header, vendored)

  Output: live/native/aidgl.{html,js,wasm}
#>
param(
  [string]$Root = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$Emsdk = 'D:\toolchains\emsdk',
  [switch]$Release
)
$ErrorActionPreference = 'Stop'
function Say($m, $c = 'Gray') { Write-Host $m -ForegroundColor $c }

$here = Join-Path $Root 'tools\native'
$src = Join-Path $here 'aidgl.c'
$outDir = Join-Path $Root 'live\native'
$binDir = Join-Path $here 'data'

if (-not (Test-Path $src)) { Say "missing $src" Red; exit 1 }

$emcc = Join-Path $Emsdk 'upstream\emscripten\emcc.exe'
if (-not (Test-Path $emcc)) {
  Say "Emscripten not found at $emcc" Red
  Say 'Run tools/native/setup_toolchain.ps1 first.' Yellow
  exit 1
}

# emsdk's own python and node, so we do not fight the Store-python alias
$env:EMSDK = $Emsdk
$env:EM_CONFIG = Join-Path $Emsdk '.emscripten'
$env:EMSDK_PYTHON = (Get-ChildItem (Join-Path $Emsdk 'python') -Directory |
                     Select-Object -First 1).FullName + '\python.exe'
$env:EMSDK_NODE = (Get-ChildItem (Join-Path $Emsdk 'node') -Directory |
                   Select-Object -First 1).FullName + '\bin\node.exe'

# the track binary is embedded, so the page is self-contained
$track = Join-Path $binDir 'track_baker_stjoe.bin'
if (-not (Test-Path $track)) {
  Say 'track binary missing — running the exporter' Yellow
  & python (Join-Path $here 'export_track_bin.py') baker_stjoe
  if (-not (Test-Path $track)) { Say 'exporter failed' Red; exit 1 }
}

New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$out = Join-Path $outDir 'aidgl.html'

$opt = if ($Release) { '-O3' } else { '-O2' }

$cargs = @(
  $src,
  '-o', $out,
  $opt,
  '-std=c11',
  "-I$here",
  '-DNDEBUG',
  '-sUSE_WEBGL2=1',
  '-sFULL_ES3=1',
  '-sMIN_WEBGL_VERSION=2',
  '-sMAX_WEBGL_VERSION=2',
  '-sALLOW_MEMORY_GROWTH=1',
  '-sINITIAL_MEMORY=134217728',
  '-sSTACK_SIZE=1048576',
  '-sEXIT_RUNTIME=0',
  '-sASSERTIONS=0',
  '--embed-file', "$track@track_baker_stjoe.bin",
  '--shell-file', (Join-Path $here 'shell.html'),
  '-lGL'
)

Say "emcc $($cargs -join ' ')" DarkGray
& $emcc @cargs
if ($LASTEXITCODE -ne 0) { Say 'native web build FAILED' Red; exit 1 }

Get-ChildItem $outDir -File | ForEach-Object {
  Say ("  {0,-16} {1,10:N0} bytes" -f $_.Name, $_.Length) Green
}
Say 'OK  live/native/aidgl.html' Green
