# Daily dependency auto-update with tests and rollback.
# Only updates within the semver ranges declared in package.json (no majors).
# If tests fail, package.json/package-lock.json are restored.
# Messages are ASCII: Windows PowerShell 5.1 reads .ps1 as ANSI without a BOM.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$log = Join-Path $logDir 'auto-update.log'

function Write-Log($message) {
  $line = '[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] ' + $message
  Add-Content -Path $log -Value $line -Encoding UTF8
  Write-Output $line
}

$pkg = Join-Path $root 'package.json'
$lock = Join-Path $root 'package-lock.json'
$bakPkg = Join-Path $logDir 'package.json.autoupdate.bak'
$bakLock = Join-Path $logDir 'package-lock.json.autoupdate.bak'

Copy-Item $pkg $bakPkg -Force
Copy-Item $lock $bakLock -Force

Push-Location $root
try {
  Write-Log '=== auto update ==='
  $hashBefore = (Get-FileHash $lock).Hash
  & npm update 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'npm update failed' }
  $hashAfter = (Get-FileHash $lock).Hash
  if ($hashBefore -eq $hashAfter) {
    Write-Log 'no dependency changes'
    Remove-Item $bakPkg, $bakLock -Force -ErrorAction SilentlyContinue
    return
  }
  Write-Log 'dependencies updated; running tests'

  & npm run test:unit 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'unit tests failed' }

  Write-Log 'unit tests passed - update kept'
  Remove-Item $bakPkg, $bakLock -Force -ErrorAction SilentlyContinue
} catch {
  Write-Log ('auto update FAILED: ' + $_.Exception.Message + ' - restoring package files')
  Copy-Item $bakPkg $pkg -Force
  Copy-Item $bakLock $lock -Force
  & npm install --prefer-offline 2>&1 | Out-Null
  Write-Log 'package files restored'
} finally {
  Pop-Location
}
