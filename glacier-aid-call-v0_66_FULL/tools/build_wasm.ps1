<#
  build_wasm.ps1 — compile tools/wasm/aid_kernel.c to WebAssembly.

  Freestanding (-nostdlib): the kernel deliberately uses no libc and no libm,
  and avoids trig entirely by working in road-relative coordinates, so nothing
  has to be imported from JS. sqrt/floor/fabs come from the clang builtins
  (MSVC takes the <math.h> path instead — see the guard at the top of the .c).

  Prereq: LLVM (clang + wasm-ld) resident at C:\Program Files\LLVM\bin
  (see ..\..\TOOLCHAIN_REGISTRY.md — one machine-wide copy).

  Output: live/aid_kernel.wasm   (loader live/js/kernel.js prefers it and
  falls back to the JS twin, so the game still boots if the file is missing).
#>
param([string]$Root = (Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference = 'Stop'
function Say($m, $c = 'Gray') { Write-Host $m -ForegroundColor $c }

$src = Join-Path $Root 'tools\wasm\aid_kernel.c'
$out = Join-Path $Root 'live\aid_kernel.wasm'
if (-not (Test-Path $src)) { Say "missing $src" Red; exit 1 }

if (-not (Get-Command clang -ErrorAction SilentlyContinue)) {
  $llvm = 'C:\Program Files\LLVM\bin'
  if (Test-Path (Join-Path $llvm 'clang.exe')) { $env:PATH = "$llvm;$env:PATH" }
  else { Say 'clang not found. winget install LLVM.LLVM' Yellow; exit 1 }
}

# Anything not named here is dead-stripped by wasm-ld and simply will not be
# on the instance — which shows up as a silent fallback to the JS twin rather
# than an error. Keep this list in step with the .c.
$exports = @(
  'ac_sim_reset', 'ac_set_vehicle', 'ac_set_surface', 'ac_sim_step', 'ac_land',
  'ac_get_speed', 'ac_get_lateral', 'ac_get_drift', 'ac_get_yaw',
  'ac_get_patient', 'ac_get_strain', 'ac_get_odo', 'ac_version',
  'ac_era_limit_mph', 'ac_pole_design', 'ac_pole_design_at', 'ac_era_vehicle',
  'ac_gear_count', 'ac_gear_top_mps', 'ac_gear_for_speed', 'ac_gear_rev',
  'ac_traffic_reset', 'ac_traffic_step', 'ac_traffic_count', 'ac_traffic_s',
  'ac_traffic_lat', 'ac_traffic_speed', 'ac_traffic_kind',
  'ac_traffic_behaviour', 'ac_traffic_take_hit',
  'ac_score', 'ac_rank', 'ac_rand', 'ac_randf', 'ac_mix', 'ac_surface_grip',
  '__heap_base'
) | ForEach-Object { "-Wl,--export=$_" }

$cargs = @(
  '--target=wasm32', '-O3', '-nostdlib', '-ffreestanding', '-std=c99',
  '-Wl,--no-entry', '-Wl,--allow-undefined', '-Wl,--initial-memory=1048576'
) + $exports + @('-o', $out, $src)

Say "clang $($cargs -join ' ')" DarkGray
& clang @cargs
if ($LASTEXITCODE -ne 0) { Say 'wasm build FAILED' Red; exit 1 }
Say ("OK  {0}  ({1:N0} bytes)" -f $out, (Get-Item $out).Length) Green

# The native parity battery is the licence for the JS twin to exist at all.
$gcc = Get-Command gcc -ErrorAction SilentlyContinue
if ($gcc) {
  $exe = Join-Path $Root 'tools\wasm\_out\parity.exe'
  New-Item -ItemType Directory -Force -Path (Split-Path $exe) | Out-Null
  & gcc -O2 -std=c99 -DAC_SELFTEST -o $exe $src -lm
  if ($LASTEXITCODE -eq 0) {
    & $exe | Out-File -FilePath (Join-Path $Root 'tools\wasm\_out\parity_native.txt') -Encoding utf8
    Say 'parity battery -> tools/wasm/_out/parity_native.txt' Green
  }
} else {
  Say 'gcc missing — skipped the native parity battery' Yellow
}
