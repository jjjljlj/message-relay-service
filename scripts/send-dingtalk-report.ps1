param(
  [string]$ConfigPath = "..\config\config.example.json",
  [string]$Title = "",
  [string]$ReportPath = "",
  [switch]$AllowRealSend
)

$ErrorActionPreference = "Stop"

function Get-DingTalkSignedUrl {
  param(
    [string]$Webhook,
    [string]$Secret
  )

  if ([string]::IsNullOrWhiteSpace($Secret)) {
    return $Webhook
  }

  $timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $stringToSign = "$timestamp`n$Secret"
  $secretBytes = [Text.Encoding]::UTF8.GetBytes($Secret)
  $signBytes = [Text.Encoding]::UTF8.GetBytes($stringToSign)
  $hmac = New-Object System.Security.Cryptography.HMACSHA256
  $hmac.Key = $secretBytes
  $hash = $hmac.ComputeHash($signBytes)
  $sign = [Convert]::ToBase64String($hash)
  $encodedSign = [uri]::EscapeDataString($sign)

  if ($Webhook.Contains("?")) {
    return "$Webhook&timestamp=$timestamp&sign=$encodedSign"
  }

  return "$Webhook?timestamp=$timestamp&sign=$encodedSign"
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Resolve-Path (Join-Path $scriptDir "..")
if ([System.IO.Path]::IsPathRooted($ConfigPath)) {
  $resolvedConfigPath = Resolve-Path $ConfigPath
} else {
  $resolvedConfigPath = Resolve-Path (Join-Path $scriptDir $ConfigPath)
}
$config = Get-Content -Raw -Encoding UTF8 $resolvedConfigPath | ConvertFrom-Json

if ([string]::IsNullOrWhiteSpace($Title)) {
  $Title = $config.report.defaultTitle
}

if ([string]::IsNullOrWhiteSpace($ReportPath)) {
  $ReportPath = $config.report.templatePath
}

$resolvedReportPath = Resolve-Path (Join-Path $projectRoot $ReportPath)
$content = Get-Content -Raw -Encoding UTF8 $resolvedReportPath
$replyUrl = [Environment]::GetEnvironmentVariable($config.report.replyUrlEnv, "User")
if ([string]::IsNullOrWhiteSpace($replyUrl)) {
  $replyUrl = [Environment]::GetEnvironmentVariable($config.report.replyUrlEnv, "Machine")
}
if ([string]::IsNullOrWhiteSpace($replyUrl)) {
  $replyUrl = [Environment]::GetEnvironmentVariable($config.report.replyUrlEnv, "Process")
}
if ([string]::IsNullOrWhiteSpace($replyUrl)) {
  $replyUrl = "http://127.0.0.1:8787/?token=local-dev-token"
}
$content = $content.Replace("{{INSTRUCTION_FORM_URL}}", $replyUrl).Replace("{{REPLY_URL}}", $replyUrl)
$outboxPath = Join-Path $projectRoot $config.report.dingtalkDryRunOutboxPath
$failureLogPath = Join-Path $projectRoot $config.report.failureLogPath
$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"

try {
  $payload = @{
    msgtype = "markdown"
    markdown = @{
      title = $Title
      text = "## $Title`n`n$content"
    }
  }

  if ($config.mode -eq "DRY_RUN") {
    $record = @"
[$timestamp] DINGTALK_DRY_RUN
Channel: dingtalk
Title: $Title
LocalReportPath: $resolvedReportPath
Payload:
$($payload | ConvertTo-Json -Depth 8)

---
"@
    Add-Content -Path $outboxPath -Value $record -Encoding UTF8
    Write-Host "DingTalk DRY_RUN completed. No real message was sent."
    Write-Host "Preview record: $outboxPath"
    exit 0
  }

  if ($config.mode -ne "LIVE") {
    throw "Invalid config: mode must be DRY_RUN or LIVE."
  }

  if (-not $AllowRealSend) {
    throw "Safety lock: real DingTalk send requires -AllowRealSend and explicit owner approval."
  }

  $channel = $config.channels.dingtalk
  $webhook = [Environment]::GetEnvironmentVariable($channel.webhookEnv, "User")
  if ([string]::IsNullOrWhiteSpace($webhook)) {
    $webhook = [Environment]::GetEnvironmentVariable($channel.webhookEnv, "Machine")
  }
  if ([string]::IsNullOrWhiteSpace($webhook)) {
    $webhook = [Environment]::GetEnvironmentVariable($channel.webhookEnv, "Process")
  }
  if ([string]::IsNullOrWhiteSpace($webhook)) {
    throw "Missing DingTalk webhook environment variable: $($channel.webhookEnv)."
  }

  $secret = [Environment]::GetEnvironmentVariable($channel.secretEnv, "User")
  if ([string]::IsNullOrWhiteSpace($secret)) {
    $secret = [Environment]::GetEnvironmentVariable($channel.secretEnv, "Machine")
  }
  if ([string]::IsNullOrWhiteSpace($secret)) {
    $secret = [Environment]::GetEnvironmentVariable($channel.secretEnv, "Process")
  }

  $signedUrl = Get-DingTalkSignedUrl -Webhook $webhook -Secret $secret
  $json = $payload | ConvertTo-Json -Depth 8
  $response = Invoke-RestMethod -Method Post -Uri $signedUrl -Body $json -ContentType "application/json;charset=utf-8"

  $record = @"
[$timestamp] DINGTALK_LIVE_SENT
Channel: dingtalk
Title: $Title
LocalReportPath: $resolvedReportPath
Response: $($response | ConvertTo-Json -Compress -Depth 8)

---
"@
  Add-Content -Path $outboxPath -Value $record -Encoding UTF8
  Write-Host "DingTalk send completed."
} catch {
  $failure = @"
[$timestamp] DINGTALK_SEND_FAILED
Channel: dingtalk
Title: $Title
LocalReportPath: $resolvedReportPath
Reason: $($_.Exception.Message)
Remedy:
1. Keep mode as DRY_RUN until the owner approves a real test.
2. For real send, set DINGTALK_WEBHOOK and DINGTALK_SECRET as local environment variables.
3. Do not write webhook or secret into files, chat, README, or logs.
4. Check DingTalk robot security settings, network, title, and report body.

---
"@
  Add-Content -Path $failureLogPath -Value $failure -Encoding UTF8
  throw
}
