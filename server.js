// Servidor sem dependências: arquivos estáticos + proxy opcional /api/icr/* -> ICR_API_URL
import http from "node:http";
import https from "node:https";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";

const API = (process.env.ICR_API_URL ?? "").replace(/\/$/, "");
const PORT = Number(process.env.PORT ?? 3000);
const ROOT = path.resolve(import.meta.dirname, "public");
const PREFIX = "/api/icr";
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json",
};

const send = (res, status, body, type = "application/json") => { res.writeHead(status, { "Content-Type": type }); res.end(body); };

async function proxy(req, res, url) {
  if (!API) return send(res, 503, JSON.stringify({ detail: "ICR_API_URL não configurada." }));

  // Stream SSE (/api/v1/events): repassa sem buffer e sem timeout
  if (url.pathname === PREFIX + "/api/v1/events") {
    const ctrl = new AbortController();
    req.on("close", () => ctrl.abort());
    try {
      const r = await fetch(API + "/api/v1/events", { headers: { Authorization: req.headers.authorization ?? "" }, signal: ctrl.signal });
      res.writeHead(r.status, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" });
      if (r.body) for await (const chunk of r.body) res.write(chunk);
      res.end();
    } catch { if (!res.headersSent) send(res, 503, "{}"); else res.end(); }
    return;
  }
  const headers = { "Content-Type": req.headers["content-type"] ?? "application/json" };
  if (req.headers.authorization) headers.Authorization = req.headers.authorization;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const hasBody = !["GET", "HEAD"].includes(req.method) && chunks.length;
  try {
    const r = await fetch(API + url.pathname.slice(PREFIX.length) + url.search, {
      method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined, signal: AbortSignal.timeout(60_000),
    });
    send(res, r.status, Buffer.from(await r.arrayBuffer()), r.headers.get("content-type") ?? "application/json");
  } catch (err) {
    send(res, 503, JSON.stringify({ detail: `API ICR indisponível (${err.message}).` }));
  }
}

// HTTPS opcional (HTTPS_PFX=caminho.pfx, HTTPS_PFX_PASSWORD): o MercadoPago.js só tokeniza cartão em https.
const tls = process.env.HTTPS_PFX ? { pfx: readFileSync(process.env.HTTPS_PFX), passphrase: process.env.HTTPS_PFX_PASSWORD } : null;
(tls ? (h) => https.createServer(tls, h) : (h) => http.createServer(h))(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname.startsWith(PREFIX + "/")) return proxy(req, res, url);

  const file = path.join(ROOT, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, "Forbidden", "text/plain");
  try {
    send(res, 200, await readFile(file), MIME[path.extname(file)] ?? "application/octet-stream");
  } catch {
    send(res, 404, "Not found", "text/plain");
  }
}).listen(PORT, () => console.log(`ICR Repasse em ${tls ? "https" : "http"}://localhost:${PORT} -> ${API || "(sem ICR_API_URL)"}`));
