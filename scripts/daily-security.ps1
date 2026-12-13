# Daily security check: npm audit, outdated dependencies, Windows Defender scan.
# Writes a report to logs\security-daily.log (messages are ASCII on purpose:
# Windows PowerShell 5.1 reads .ps1 files as ANSI when there is no BOM).
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
$report = Join-Path $logDir 'security-daily.log'

function Write-Report($message) {
  $line = '[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] ' + $message
  Add-Content -Path $report -Value $line -Encoding UTF8
  Write-Output $line
}

Write-Report '=== daily security check ==='

Push-Location $root
try {
  $auditJson = (& npm audit --json 2>$null | Out-String)
  if ($LASTEXITCODE -eq 0) {
    Write-Report 'npm audit: no known vulnerabilities'
  } else {
    try {
      $a = $auditJson | ConvertFrom-Json
      $v = $a.metadata.vulnerabilities
      Write-Report ('npm audit: critical=' + $v.critical + ' high=' + $v.high + ' moderate=' + $v.moderate + ' low=' + $v.low)
    } catch {
      Write-Report 'npm audit: reported issues (run npm audit for details)'
    }
  }

  $outdated = (& npm outdated --json 2>$null | Out-String)
  if ($outdated.Trim()) {
    try {
      $o = $outdated | ConvertFrom-Json
      $names = ($o.PSObject.Properties.Name | Sort-Object) -join ', '
      Write-Report ('outdated packages: ' + $names)
    } catch { Write-Report 'outdated packages: see npm outdated' }
  } else {
    Write-Report 'dependencies: up to date within declared ranges'
  }
} catch {
  Write-Report ('npm check failed: ' + $_.Exception.Message)
} finally {
  Pop-Location
}

try {
  $status = Get-MpComputerStatus -ErrorAction Stop
  if (-not $status.AntivirusEnabled) {
    Write-Report 'Defender: antivirus is disabled'
  } else {
    Write-Report ('Defender signatures: ' + $status.AntivirusSignatureLastUpdated)
    Start-MpScan -ScanType CustomScan -ScanPath $root -ErrorAction Stop
    Write-Report 'Defender: custom scan of the project completed'
  }
} catch {
  Write-Report ('Defender scan failed: ' + $_.Exception.Message)
}

# Keep the report bounded.
try {
  $content = Get-Content $report -Encoding UTF8
  if ($content.Count -gt 2000) { $content | Select-Object -Last 2000 | Set-Content $report -Encoding UTF8 }
} catch { }

Write-Report '=== done ==='
