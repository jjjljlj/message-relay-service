# Web 表单/指令入口方案

## 当前选择

老板已确认：双向沟通第一阶段采用“自建 Web 表单/指令入口”。

目标闭环：

1. 项目总管把汇报发到钉钉。
2. 汇报里附带一个回复入口链接。
3. 老板点击链接进入 Web 表单。
4. 老板填写指令、确认意见或补充资料路径。
5. 表单把指令保存到项目总管 inbound 队列。
6. 项目总管读取队列并执行。

## 本地 MVP

本地服务文件：

```text
scripts/web-inbound-server.js
```

本地队列位置：

```text
queues/inbound/instructions.jsonl
```

本地打开地址：

```text
http://127.0.0.1:8787/?token=local-dev-token
```

说明：`local-dev-token` 只用于本地 MVP。后续公网部署必须换成老板确认的随机口令，并只放环境变量。

## 表单字段

| 字段 | 说明 |
|---|---|
| 老板姓名/来源 | 例如老板、钉钉群、项目会议 |
| 项目选择 | 数码、短剧、跨境、炒股AI、消息中转、总管 |
| 优先级 | P0-紧急、P1-重要、P2-正常、P3-待办 |
| 指令内容 | 老板的具体指令、确认意见或补充要求 |
| 是否需要钉钉回复 | 是/否 |
| 附件/路径 | 文件路径、网盘说明、钉钉附件名称 |
| 创建时间 | 服务自动生成 |

每条记录以 JSONL 追加保存，方便后续项目总管逐条读取。

## 如何本地启动

使用项目内置 Node 运行：

```powershell
C:\Users\Administrator\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe C:\Users\Administrator\Documents\Codex\2026-07-01\new-chat\outputs\message-relay-service\scripts\web-inbound-server.js
```

打开：

```text
http://127.0.0.1:8787/?token=local-dev-token
```

## 如何提交测试指令

在表单里填写：

- 老板姓名/来源：老板测试
- 项目选择：消息中转
- 优先级：P1-重要
- 指令内容：测试本地指令入口是否能进入 inbound 队列
- 是否需要钉钉回复：是
- 附件/路径：可留空

提交后查看：

```text
queues/inbound/instructions.jsonl
```

## 安全边界

本地 MVP 已做：

- 访问链接必须带 token 参数。
- 提交记录保存到本地队列。
- 访问和提交写入本地日志。
- 不收集密码、API Key、银行卡、身份证等敏感信息。

后续公网部署必须补齐：

- HTTPS。
- 强随机口令。
- 访问日志。
- 限流。
- 来源校验。
- 更完整的错误告警。

## 公网部署三选一

| 方案 | 结论 | 适合情况 |
|---|---|---|
| Render | 推荐 | 想要稳定公网地址，少折腾服务器 |
| Cloudflare Tunnel | 推荐 | 想把本地服务安全暴露出去，便于快速试用 |
| 内网穿透 | 可用但谨慎 | 临时测试可以，长期稳定性和安全要额外评估 |

建议：如果老板希望尽快稳定使用，优先 Render；如果只是先让老板点链接测试本机服务，优先 Cloudflare Tunnel。

## 当前不做

- 不上传公网。
- 不暴露钉钉 Webhook 或 Secret。
- 不真实发送钉钉消息。
- 不做个人微信自动化。
- 不收集任何敏感账号或支付信息。
