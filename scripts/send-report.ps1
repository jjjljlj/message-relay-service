param(
  [string]$ConfigPath = "..\config\config.example.json",
  [string]$Title = "",
  [string]$ReportPath = "",
  [switch]$AllowRealSend
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Resolve-Path (Join-Path $scriptDir "..")
$resolvedConfigPath = Resolve-Path (Join-Path $scriptDir $ConfigPath)
$config = Get-Content -Raw -Encoding UTF8 $resolvedConfigPath | ConvertFrom-Json

if ([string]::IsNullOrWhiteSpace($Title)) {
  $Title = $config.report.defaultTitle
}

if ([string]::IsNullOrWhiteSpace($ReportPath)) {
  $ReportPath = $config.report.templatePath
}

$resolvedReportPath = Resolve-Path (Join-Path $projectRoot $ReportPath)
$content = Get-Content -Raw -Encoding UTF8 $resolvedReportPath
$outboxPath = Join-Path $projectRoot $config.report.dryRunOutboxPath
$failureLogPath = Join-Path $projectRoot $config.report.failureLogPath
$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

try {
  if ($config.mode -eq "DRY_RUN") {
  $record = @"
[$timestamp] DRY_RUN
Channel: $($config.defaultChannel)
Title: $Title
LocalReportPath: $resolvedReportPath
Report:
$content

---
"@
    Add-Content -Path $outboxPath -Value $record -Encoding UTF8
    Write-Host "DRY_RUN completed. No real WeChat/PushPlus message was sent."
    Write-Host "Preview record: $outboxPath"
    exit 0
  }

  if ($config.mode -ne "LIVE") {
    throw "Invalid config: mode must be DRY_RUN or LIVE."
  }

  if (-not $AllowRealSend) {
    throw "Safety lock: real send requires -AllowRealSend and explicit owner approval."
  }

  if ($config.defaultChannel -ne "pushplus") {
    throw "MVP only supports real sending through PushPlus. Other channels are reserved adapters."
  }

  $pushplus = $config.channels.pushplus
  $token = [Environment]::GetEnvironmentVariable($pushplus.tokenEnv, "User")
  if ([string]::IsNullOrWhiteSpace($token)) {
    $token = [Environment]::GetEnvironmentVariable($pushplus.tokenEnv, "Machine")
  }
  if ([string]::IsNullOrWhiteSpace($token)) {
    $token = [Environment]::GetEnvironmentVariable($pushplus.tokenEnv, "Process")
  }
  if ([string]::IsNullOrWhiteSpace($token)) {
    throw "Missing PushPlus token environment variable: $($pushplus.tokenEnv). Configure it locally; never write it into code or docs."
  }

  $body = @{
    token = $token
    title = $Title
    content = $content
    template = $pushplus.template
    channel = $pushplus.channel
  } | ConvertTo-Json -Depth 4

  $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($body)
  $response = Invoke-RestMethod -Method Post -Uri $pushplus.endpoint -Body $bodyBytes -ContentType "application/json;charset=utf-8"
  if ($null -ne $response.code -and [int]$response.code -ne 200) {
    throw "PushPlus API returned code $($response.code): $($response.msg) $($response.data)"
  }
  $record = @"
[$timestamp] LIVE_SENT
Channel: pushplus
Title: $Title
LocalReportPath: $resolvedReportPath
Response: $($response | ConvertTo-Json -Compress -Depth 6)

---
"@
  Add-Content -Path $outboxPath -Value $record -Encoding UTF8
  Write-Host "PushPlus send completed."
} catch {
  $failure = @"
[$timestamp] SEND_FAILED
Channel: $($config.defaultChannel)
Title: $Title
LocalReportPath: $resolvedReportPath
Reason: $($_.Exception.Message)
Remedy:
1. Confirm config mode. Default should be DRY_RUN.
2. For real send, the owner must provide token and approve the test.
3. Keep token in environment variables only; never write it into code, README, or logs.
4. Check network, PushPlus service status, title, and report body.

---
"@
  Add-Content -Path $failureLogPath -Value $failure -Encoding UTF8
  throw
}
