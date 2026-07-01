# 消息中转中心最小服务设计

## 总体结构

```text
项目总管
  -> send
  -> 钉钉/飞书群
  -> receive
  -> 项目总管指令队列
```

## send：项目总管到钉钉/飞书

第一阶段只做钉钉 DRY_RUN 和钉钉真实发送能力。

发送流程：

1. 读取汇报模板。
2. 读取本地配置。
3. 判断是否 DRY_RUN。
4. DRY_RUN：写入本地预览日志，不发消息。
5. LIVE：必须有老板授权、本机环境变量、显式发送开关。
6. 发送后记录结果。

## receive：钉钉/飞书到项目总管指令队列

第一阶段先采用自建 Web 表单/指令入口，不直接接钉钉/飞书事件回调。

接收流程设计：

1. 钉钉汇报里附回复入口链接。
2. 老板打开 Web 表单。
3. 服务校验链接 token。
4. 老板提交指令。
5. 写入 `queues/inbound/instructions.jsonl`。
6. 项目总管读取队列并转成任务。
7. 处理完成后移动到 `queues/processed/`。

后续如果要直接在钉钉/飞书里回复，再接机器人事件回调或企业内部应用。

## logs：收发日志和失败日志

建议日志分三类：

| 日志 | 用途 |
|---|---|
| `logs/dingtalk-dry-run-outbox.log` | 钉钉 DRY_RUN 预览和发送记录 |
| `logs/dry-run-outbox.log` | 原 PushPlus MVP 预览和发送记录 |
| `logs/failures.log` | 发送失败、配置缺失、授权缺失、签名异常 |
| `logs/web-inbound-access.log` | Web 指令入口访问和提交记录 |

失败日志必须包含：

- 失败时间。
- 通道。
- 本地报告路径。
- 失败原因。
- 补救步骤。

## security：安全规则

1. Webhook、Secret、Token 只放环境变量。
2. 不写入 README、配置文件、聊天记录、日志。
3. 真实发送必须由老板明确授权。
4. 默认 `DRY_RUN`。
5. 真实发送必须显式加 `-AllowRealSend`。
6. 接收消息必须校验签名。
7. 不使用个人微信自动化。
8. Web 指令入口先用 token 参数，公网部署必须加 HTTPS、强口令、访问日志和限流。

## PushPlus 定位

PushPlus 只作为备用单向通知。它不适合作为长期沟通中心，也不承担双向接收老板指令。
