# Copies new encrypted backups to the office disk and checks every copy. Never deletes or changes anything in the source.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\copy-backups-to-office.ps1 -Destination E:\ColorvisionBackups
# Exit code 0: every backup is on the disk. 1: read the log.
param(
  [Parameter(Mandatory = $true)][string]$Destination,
  [string]$Source = (Join-Path $PSScriptRoot '..\backups'),
  [string]$LogFile = (Join-Path $Destination 'copy-log.txt')
)
$ErrorActionPreference = 'Stop'

# The disk itself must be there: creating the folder on a missing drive letter would hide an unplugged disk.
if (-not (Test-Path -LiteralPath $Destination -PathType Container)) {
  Write-Host "Destination not found: $Destination (is the disk plugged in?)"
  exit 1
}
function Write-Log([string]$Text) {
  $line = '{0:yyyy-MM-dd HH:mm:ss}  {1}' -f (Get-Date), $Text
  Add-Content -LiteralPath $LogFile -Value $line -Encoding UTF8
  Write-Host $line
}
function Get-Sha([string]$Path) { (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash }

$failed = 0
$copied = 0
try {
  $files = @(Get-ChildItem -LiteralPath $Source -Filter '*.cvbackup' -File)
  foreach ($file in $files) {
    $target = Join-Path $Destination $file.Name
    try {
      # The .sha256 file was written by the backup itself, so a file damaged since then is not copied.
      $expected = ((Get-Content -LiteralPath "$($file.FullName).sha256" -TotalCount 1) -split '\s+')[0]
      if (Test-Path -LiteralPath $target) {
        if ((Get-Sha $target) -ne $expected) { throw 'the copy on the disk is different, look at it by hand' }
        continue
      }
      if ((Get-Sha $file.FullName) -ne $expected) { throw 'the source file is damaged' }
      Copy-Item -LiteralPath $file.FullName -Destination "$target.part" -Force
      if ((Get-Sha "$target.part") -ne $expected) { throw 'the copy does not match' }
      Copy-Item -LiteralPath "$($file.FullName).sha256" -Destination "$target.sha256" -Force
      Move-Item -LiteralPath "$target.part" -Destination $target
      $copied++
      Write-Log "copied $($file.Name)"
    } catch {
      $failed++
      Write-Log "FAILED $($file.Name): $($_.Exception.Message)"
    }
  }
  if ($files.Count -eq 0) { $failed++; Write-Log "FAILED: no backup files in $Source" }
} catch {
  $failed++
  Write-Log "FAILED: $($_.Exception.Message)"
}
Write-Log "done: $copied new, $failed failed"
if ($failed) { exit 1 }
exit 0
