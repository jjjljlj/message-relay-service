const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const projectRoot = path.resolve(__dirname, "..");
const configPath = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : path.join(projectRoot, "config", "config.example.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const webForm = config.webForm || {};
const host = process.env.MESSAGE_FORM_HOST || webForm.host || "127.0.0.1";
const port = Number(process.env.MESSAGE_FORM_PORT || webForm.port || 8787);
const tokenEnv = webForm.accessTokenEnv || "MESSAGE_FORM_TOKEN";
const accessToken = process.env[tokenEnv] || webForm.defaultLocalToken || "local-dev-token";
const queuePath = path.join(projectRoot, webForm.instructionsQueuePath || "queues/inbound/instructions.jsonl");
const accessLogPath = path.join(projectRoot, webForm.accessLogPath || "logs/web-inbound-access.log");
const failureLogPath = path.join(projectRoot, config.report?.failureLogPath || "logs/failures.log");

fs.mkdirSync(path.dirname(queuePath), { recursive: true });
fs.mkdirSync(path.dirname(accessLogPath), { recursive: true });

function now() {
  return new Date().toISOString();
}

function appendLine(filePath, value) {
  fs.appendFileSync(filePath, `${value}\n`, "utf8");
}

function send(res, status, body, contentType = "text/html; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": contentType,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 20000) {
        reject(new Error("Request body too large."));
        req.destroy();
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

function renderForm(token, message = "") {
  const safeToken = encodeURIComponent(token);
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>项目总管指令入口</title>
  <style>
    body { margin: 0; font-family: Arial, "Microsoft YaHei", sans-serif; background: #f6f7f9; color: #1f2329; }
    main { max-width: 760px; margin: 32px auto; padding: 0 18px 40px; }
    h1 { font-size: 26px; margin: 0 0 8px; }
    p { line-height: 1.7; }
    form { background: #fff; border: 1px solid #d9dde5; border-radius: 8px; padding: 22px; }
    label { display: block; margin: 16px 0 6px; font-weight: 700; }
    input, select, textarea { box-sizing: border-box; width: 100%; border: 1px solid #c9ced8; border-radius: 6px; padding: 10px 12px; font-size: 15px; }
    textarea { min-height: 150px; resize: vertical; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .hint { color: #5f6777; font-size: 14px; }
    .ok { background: #edf8f1; border: 1px solid #9fd8b2; color: #176b36; padding: 10px 12px; border-radius: 6px; }
    button { margin-top: 18px; background: #1f6feb; color: #fff; border: 0; border-radius: 6px; padding: 12px 18px; font-size: 16px; cursor: pointer; }
    button:hover { background: #185abc; }
    @media (max-width: 640px) { .row { grid-template-columns: 1fr; } main { margin-top: 20px; } }
  </style>
</head>
<body>
  <main>
    <h1>项目总管指令入口</h1>
    <p class="hint">请只填写项目指令、确认意见、资料路径或附件说明。不要提交密码、API Key、银行卡、身份证等敏感信息。</p>
    ${message ? `<p class="ok">${escapeHtml(message)}</p>` : ""}
    <form method="post" action="/submit?token=${safeToken}">
      <div class="row">
        <div>
          <label for="bossName">老板姓名/来源</label>
          <input id="bossName" name="bossName" maxlength="80" placeholder="例如：老板 / 钉钉群 / 项目会议" required>
        </div>
        <div>
          <label for="project">项目选择</label>
          <select id="project" name="project" required>
            <option value="总管">总管</option>
            <option value="数码">数码</option>
            <option value="短剧">短剧</option>
            <option value="跨境">跨境</option>
            <option value="炒股AI">炒股AI</option>
            <option value="消息中转">消息中转</option>
          </select>
        </div>
      </div>
      <div class="row">
        <div>
          <label for="priority">优先级</label>
          <select id="priority" name="priority" required>
            <option value="P0-紧急">P0-紧急</option>
            <option value="P1-重要" selected>P1-重要</option>
            <option value="P2-正常">P2-正常</option>
            <option value="P3-待办">P3-待办</option>
          </select>
        </div>
        <div>
          <label for="needDingTalkReply">是否需要钉钉回复</label>
          <select id="needDingTalkReply" name="needDingTalkReply" required>
            <option value="是">是</option>
            <option value="否">否</option>
          </select>
        </div>
      </div>
      <label for="instruction">指令内容</label>
      <textarea id="instruction" name="instruction" maxlength="6000" placeholder="请写清要做什么、截止时间、判断标准。" required></textarea>
      <label for="attachmentPath">附件/路径</label>
      <input id="attachmentPath" name="attachmentPath" maxlength="1000" placeholder="例如：本地文件路径、网盘说明、钉钉附件名称，可留空">
      <button type="submit">提交给项目总管</button>
    </form>
  </main>
</body>
</html>`;
}

function isAuthorized(url) {
  return url.searchParams.get("token") === accessToken;
}

function validate(value, maxLength) {
  const text = String(value || "").trim();
  return text.slice(0, maxLength);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || `${host}:${port}`}`);
  const remote = req.socket.remoteAddress || "unknown";

  try {
    if (!isAuthorized(url)) {
      appendLine(accessLogPath, JSON.stringify({ time: now(), remote, path: url.pathname, status: 403 }));
      return send(res, 403, "<h1>访问口令无效</h1><p>请使用项目总管提供的完整回复入口链接。</p>");
    }

    if (req.method === "GET" && url.pathname === "/") {
      appendLine(accessLogPath, JSON.stringify({ time: now(), remote, path: url.pathname, status: 200 }));
      return send(res, 200, renderForm(accessToken));
    }

    if (req.method === "POST" && url.pathname === "/submit") {
      const body = await readBody(req);
      const params = new URLSearchParams(body);
      const record = {
        id: crypto.randomUUID(),
        bossName: validate(params.get("bossName"), 80),
        source: validate(params.get("bossName"), 80),
        project: validate(params.get("project"), 40),
        priority: validate(params.get("priority"), 20),
        instruction: validate(params.get("instruction"), 6000),
        needDingTalkReply: validate(params.get("needDingTalkReply"), 4),
        attachmentPath: validate(params.get("attachmentPath"), 1000),
        createdAt: now(),
        channel: "web-form-local"
      };

      if (!record.bossName || !record.project || !record.priority || !record.instruction) {
        return send(res, 400, renderForm(accessToken, "提交失败：老板姓名/来源、项目、优先级和指令内容不能为空。"));
      }

      appendLine(queuePath, JSON.stringify(record));
      appendLine(accessLogPath, JSON.stringify({ time: now(), remote, path: url.pathname, status: 201, instructionId: record.id }));
      return send(res, 201, renderForm(accessToken, `已提交给项目总管，指令编号：${record.id}`));
    }

    appendLine(accessLogPath, JSON.stringify({ time: now(), remote, path: url.pathname, status: 404 }));
    return send(res, 404, "<h1>页面不存在</h1>");
  } catch (error) {
    appendLine(failureLogPath, JSON.stringify({ time: now(), channel: "web-form", reason: error.message }));
    return send(res, 500, "<h1>提交失败</h1><p>本地服务已记录失败原因，请项目总管查看失败日志。</p>");
  }
});

server.listen(port, host, () => {
  console.log(`Web instruction form is running: http://${host}:${port}/?token=${encodeURIComponent(accessToken)}`);
  console.log(`Inbound queue: ${queuePath}`);
});
