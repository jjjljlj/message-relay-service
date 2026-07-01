import http from "node:http";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const rootDir = join(__dirname, "..");
const publicDir = join(__dirname, "public");
const dataDir = process.env.MESSAGE_RELAY_DATA_DIR
  ? normalize(process.env.MESSAGE_RELAY_DATA_DIR)
  : rootDir;
const queueDir = join(dataDir, "queues", "inbound");
const queueFile = join(queueDir, "instructions.jsonl");
const port = Number(process.env.PORT || process.env.MESSAGE_RELAY_PORT || 8790);
const accessToken = String(process.env.MESSAGE_RELAY_ACCESS_TOKEN || "local-test").trim();

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(JSON.stringify(payload));
}

function sanitizeText(value, limit = 2000) {
  return String(value ?? "").trim().slice(0, limit);
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function assertAccess(req, url) {
  const token = req.headers["x-relay-token"] || url.searchParams.get("token");
  if (!accessToken || token !== accessToken) {
    const error = new Error("访问口令不正确。");
    error.statusCode = 401;
    throw error;
  }
}

async function saveInstruction(payload, req) {
  const instruction = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    source: sanitizeText(payload.source || "web-form", 120),
    bossName: sanitizeText(payload.bossName, 120),
    project: sanitizeText(payload.project, 80),
    priority: sanitizeText(payload.priority || "P1", 20),
    needDingTalkReply: Boolean(payload.needDingTalkReply),
    instruction: sanitizeText(payload.instruction, 4000),
    attachmentOrPath: sanitizeText(payload.attachmentOrPath, 1200),
    status: "new",
    userAgent: sanitizeText(req.headers["user-agent"], 300)
  };
  if (!instruction.instruction) {
    const error = new Error("请填写指令内容。");
    error.statusCode = 400;
    throw error;
  }
  await mkdir(queueDir, { recursive: true });
  await appendFile(queueFile, `${JSON.stringify(instruction)}\n`, "utf8");
  return instruction;
}

async function handleApi(req, res, url) {
  try {
    if (req.method === "POST" && url.pathname === "/api/instructions") {
      assertAccess(req, url);
      const saved = await saveInstruction(await readJson(req), req);
      sendJson(res, 200, { ok: true, id: saved.id, createdAt: saved.createdAt });
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/health") {
      sendJson(res, 200, { ok: true, queueFile });
      return;
    }
    sendJson(res, 404, { error: "API not found" });
  } catch (error) {
    sendJson(res, error.statusCode || 500, { error: error.message });
  }
}

async function serveStatic(req, res, url) {
  const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
  const safePath = normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(publicDir, safePath);
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  try {
    const content = await readFile(filePath);
    res.writeHead(200, {
      "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(content);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith("/api/")) {
    await handleApi(req, res, url);
    return;
  }
  await serveStatic(req, res, url);
});

server.listen(port, () => {
  console.log(`Message relay instruction form: http://localhost:${port}/?token=${encodeURIComponent(accessToken)}`);
});
