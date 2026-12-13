# Register daily MIX maintenance tasks in Windows Task Scheduler.
# Runs without OpenCode host: security check at 09:00, dependency update at 10:00.
# Messages are ASCII: Windows PowerShell 5.1 reads .ps1 files as ANSI without a BOM.
param([switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$securityScript = Join-Path $root 'scripts\daily-security.ps1'
$updateScript = Join-Path $root 'scripts\auto-update.ps1'
$taskSecurity = 'MIX Browser Daily Security'
$taskUpdate = 'MIX Browser Daily Dependency Update'

if ($Uninstall) {
  foreach ($name in @($taskSecurity, $taskUpdate)) {
    if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
      Unregister-ScheduledTask -TaskName $name -Confirm:$false
      Write-Output ('unregistered: ' + $name)
    } else {
      Write-Output ('not present: ' + $name)
    }
  }
  return
}

function Register-MixTask($name, $script, $time) {
  if (-not (Test-Path $script)) { throw ('script not found: ' + $script) }
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -ExecutionPolicy Bypass -File "' + $script + '"') -WorkingDirectory $root
  $trigger = New-ScheduledTaskTrigger -Daily -At ([datetime]$time)
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2) -DontStopOnIdleEnd -AllowStartIfOnBatteries
  $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  $principal = New-ScheduledTaskPrincipal -UserId $currentUser -LogonType Interactive -RunLevel Limited
  Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Description 'MIX Browser daily maintenance (installed by scripts/install-daily-tasks.ps1)' -Force | Out-Null
  Write-Output ('registered: ' + $name + ' at ' + $time)
}

Register-MixTask $taskSecurity $securityScript '09:00'
Register-MixTask $taskUpdate $updateScript '10:00'

Write-Output '--- scheduled tasks ---'
Get-ScheduledTask -TaskName 'MIX Browser*' | ForEach-Object {
  $info = Get-ScheduledTaskInfo -TaskName $_.TaskName
  Write-Output ($_.TaskName + ' | state=' + $_.State + ' | next run: ' + $info.NextRunTime)
}
