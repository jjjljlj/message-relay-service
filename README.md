# 消息中转中心 MVP

## 当前路线结论

老板问“通过飞书或者钉钉实现我们两个的交流可以吗？”结论：可以。

当前推荐路线：

1. 钉钉优先：先用钉钉群自定义机器人做项目总管到老板的消息推送；后续用机器人事件回调或企业内部应用做双向。
2. 飞书备选：自定义机器人适合单向推送；双向需要飞书应用机器人和事件订阅。
3. PushPlus 降级：只保留为备用单向通知，不再作为长期沟通中心。
4. 个人微信不做：不登录、不托管、不监听、不模拟点击老板个人微信。

## 为什么调整

PushPlus 适合“提醒老板看一眼”，但不适合承载稳定沟通中心，尤其是内容限制、回复闭环和长期管理都比较麻烦。钉钉/飞书更适合做正式的项目沟通通道，后续可以扩展为双向指令队列。

## MVP 做什么

第一阶段先跑通：

- send：项目总管 -> 钉钉/飞书群。
- reply link：钉钉汇报里附 Web 表单回复入口。
- receive：老板 -> Web 表单 -> 项目总管 inbound 队列。
- logs：本地记录 DRY_RUN、发送记录和失败原因。
- security：Webhook、Secret、Token 只放本机环境变量，不写入代码、文档或日志。

## 通道优先级

| 优先级 | 通道 | 用途 | 当前状态 |
|---|---|---|---|
| P0 | 钉钉自定义机器人 | 项目汇报单向推送，后续扩展双向 | 已补 DRY_RUN 发送脚本 |
| P1 | 钉钉企业内部应用/事件回调 | 接收老板消息，进入项目总管指令队列 | 待老板提供钉钉组织和配置权限 |
| P1 | 飞书自定义机器人 | 单向推送备选 | 已写操作指南 |
| P2 | 飞书应用机器人/事件订阅 | 双向沟通备选 | 待应用配置 |
| P3 | PushPlus | 备用单向通知 | 保留原 MVP，不作为主通道 |

## 已有文件

```text
message-relay-service/
  README.md
  config/
    config.example.json
    config.local.example.json
  docs/
    adapter-roadmap.md
    boss-dingtalk-guide.md
    feishu-backup-guide.md
    service-design.md
    web-form-entry.md
  logs/
    dry-run-outbox.log
    failures.log
  queues/
    inbound/
    processed/
  scripts/
    send-dingtalk-report.ps1
    send-report.ps1
  web/
    instruction-server.mjs
    public/
  templates/
    project-report.md
    test-ping.md
```

## 最小使用说明

### 先跑钉钉 DRY_RUN

不会真实发送，只会写本地预览：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\Users\Administrator\Documents\Codex\2026-07-01\new-chat\outputs\message-relay-service\scripts\send-dingtalk-report.ps1"
```

预览日志：

```text
logs/dingtalk-dry-run-outbox.log
```

### 启动本地 Web 指令入口

不会上传公网，只在本机打开：

```powershell
C:\Users\Administrator\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe C:\Users\Administrator\Documents\Codex\2026-07-01\new-chat\outputs\message-relay-service\web\instruction-server.mjs
```

打开表单：

```text
http://127.0.0.1:8790/?token=local-dev-token
```

提交后保存到：

```text
queues/inbound/instructions.jsonl
```

注意：`local-dev-token` 只用于本地 MVP。公网部署前必须换成强随机口令，并只放环境变量。

### 老板给钉钉 Webhook 和加签 Secret 后测试真实发送

前提：老板明确授权测试。

Webhook 和 Secret 只放本机环境变量，不写入任何文件：

```powershell
[Environment]::SetEnvironmentVariable("DINGTALK_WEBHOOK", "老板提供的Webhook", "User")
[Environment]::SetEnvironmentVariable("DINGTALK_SECRET", "老板提供的加签Secret", "User")
```

复制本地配置：

```text
config/config.example.json -> config/config.local.json
```

把 `config.local.json` 里的 `mode` 改为 `LIVE`，不要把 Webhook 或 Secret 写进去。

真实发送必须显式加授权开关：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\Users\Administrator\Documents\Codex\2026-07-01\new-chat\outputs\message-relay-service\scripts\send-dingtalk-report.ps1" -ConfigPath "..\config\config.local.json" -AllowRealSend
```

### 设置半小时钉钉 DRY_RUN 汇报

先用 DRY_RUN 跑半小时，确认内容和频率没问题：

```powershell
$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -ExecutionPolicy Bypass -File `"C:\Users\Administrator\Documents\Codex\2026-07-01\new-chat\outputs\message-relay-service\scripts\send-dingtalk-report.ps1`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName "MessageRelayDingTalkHalfHourDryRun" -Action $action -Trigger $trigger -Description "消息中转中心钉钉半小时DRY_RUN汇报"
```

真实半小时发送必须等老板授权，并改用 `config.local.json` 和 `-AllowRealSend`。

## 老板需要提供什么

1. 确认优先使用钉钉，飞书作为备选。
2. 钉钉群是否已经建好。
3. 钉钉自定义机器人的 Webhook。
4. 钉钉自定义机器人的加签 Secret。
5. 是否允许发一条真实测试消息。
6. 后续是否要做双向：如果要，需要钉钉机器人接收消息/事件回调，或钉钉企业内部应用配置权限。
7. Web 表单后续公网部署选择：Render、Cloudflare Tunnel，还是临时内网穿透。

## 当前状态

- 已把主路线调整为钉钉优先。
- 已保留 PushPlus MVP 作为备用单向通知。
- 已新增钉钉 DRY_RUN 发送脚本。
- 已新增老板钉钉操作指南和飞书备选指南。
- 已新增本地 Web 表单/指令入口，提交后写入 inbound 队列。
- 未调用真实钉钉、飞书或 PushPlus 发送。
- 未写入任何 Webhook、Secret 或 Token。
