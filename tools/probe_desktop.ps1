param(
  [Parameter(Mandatory=$true)][string]$Executable,
  [string]$Report = 'docs/diagnostics/desktop-probe.json',
  [switch]$Source
)
$ErrorActionPreference = 'Stop'
$gacRoot = Split-Path -Parent $PSScriptRoot
$gacReport = [IO.Path]::GetFullPath((Join-Path $gacRoot $Report))
if (-not $gacReport.StartsWith($gacRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Probe report must remain in the project'
}
$gacExe = (Resolve-Path -LiteralPath $Executable).Path
$gacArguments = @()
if ($Source) { $gacArguments += ('"' + $gacRoot + '"') }
$gacArguments += @('--gac-probe', '--gac-probe-output', ('"' + $gacReport + '"'))
$env:ELECTRON_RUN_AS_NODE = $null
$gacStarted = [DateTime]::UtcNow
$gacProcess = Start-Process -FilePath $gacExe -ArgumentList $gacArguments -WorkingDirectory $gacRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput ($gacReport + '.stdout.txt') -RedirectStandardError ($gacReport + '.stderr.txt')
# Keep the native handle open before the GUI process exits, so .NET can still
# retrieve its exit status (Refresh after exit can lose it on Windows).
$gacHandle = $gacProcess.Handle
while (-not $gacProcess.WaitForExit(1000)) {
  if (([DateTime]::UtcNow - $gacStarted).TotalSeconds -gt 150) {
    $gacProcess.Kill()
    throw 'Desktop probe exceeded 150 seconds; stopped this diagnostic process'
  }
}
$gacExit = $gacProcess.ExitCode
if (-not (Test-Path -LiteralPath $gacReport)) { throw 'Executable produced no probe report' }
if ((Get-Item -LiteralPath $gacReport).LastWriteTimeUtc -lt $gacStarted) { throw 'Probe report is stale' }
$gacText = Get-Content -LiteralPath $gacReport -Raw
Write-Output $gacText
Write-Output ('Native exit code: ' + $gacExit)
$gacResult = $gacText | ConvertFrom-Json
if (-not $gacResult.ok -or $null -eq $gacExit -or $gacExit -ne 0) { exit 1 }
exit 0
