# Build the Windows installer with code signing.
# Uses the self-signed certificate from %USERPROFILE%\.mix-codesign
# (trusted only on this machine unless the .cer is installed elsewhere).
$ErrorActionPreference = 'Stop'

$dir = Join-Path $env:USERPROFILE '.mix-codesign'
$pfx = Join-Path $dir 'mix-codesign.pfx'
$pwdFile = Join-Path $dir 'password.txt'

if (-not (Test-Path $pfx) -or -not (Test-Path $pwdFile)) {
  Write-Error "Certificate not found: $pfx"
  exit 1
}

$env:CSC_LINK = $pfx
$env:CSC_KEY_PASSWORD = (Get-Content $pwdFile -Raw).Trim()

Set-Location (Join-Path $PSScriptRoot '..')
& npm run dist:win
exit $LASTEXITCODE
