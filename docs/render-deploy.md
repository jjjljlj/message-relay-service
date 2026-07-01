# Render 部署说明

## 目标

把“项目总管指令入口”部署成公网 HTTPS 链接，放到钉钉汇报里。老板点击链接后提交指令，服务保存到队列。

## Render 环境变量

必须设置：

```text
MESSAGE_RELAY_ACCESS_TOKEN=自己设置的一串访问口令
MESSAGE_RELAY_DATA_DIR=/var/data
```

Render 会自动提供：

```text
PORT
```

## 持久化磁盘

建议开启 Render Disk：

```text
mountPath=/var/data
size=1GB
```

指令队列会保存到：

```text
/var/data/queues/inbound/instructions.jsonl
```

如果不开磁盘，服务重启后队列可能丢失。

## 部署后访问

假设 Render 地址是：

```text
https://message-relay-service.onrender.com
```

表单入口就是：

```text
https://message-relay-service.onrender.com/?token=你的访问口令
```

健康检查：

```text
https://message-relay-service.onrender.com/api/health
```

## 下一步

- 把 Render 表单入口填入钉钉汇报模板 `{{INSTRUCTION_FORM_URL}}`。
- 项目总管定时读取 `/var/data/queues/inbound/instructions.jsonl` 或后续加管理接口。
- 正式版建议增加一次性链接、访问日志、限流和管理后台。
