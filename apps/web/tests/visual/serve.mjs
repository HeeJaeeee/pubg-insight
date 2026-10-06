/**
 * Minimal deterministic static file server for Storybook build output.
 *
 * Node built-ins only — no dependency addition. Serves the Storybook static
 * build (built via `storybook:build`) on a fixed port so Playwright can load
 * canonical story URLs deterministically.
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const ROOT = process.argv[2] ?? "storybook-static";
const PORT = Number(process.argv[3] ?? 4401);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    let path = url.pathname;
    if (path === "/") path = "/index.html";
    const resolved = normalize(join(ROOT, path));
    if (!resolved.startsWith(normalize(ROOT))) {
      res.writeHead(403);
      res.end("forbidden");
      return;
    }
    const info = await stat(resolved).catch(() => null);
    const target = info && info.isDirectory() ? join(resolved, "index.html") : resolved;
    const body = await readFile(target).catch(() => null);
    if (body === null) {
      const fallback = await readFile(join(ROOT, "index.html"));
      res.writeHead(200, { "content-type": MIME[".html"] });
      res.end(fallback);
      return;
    }
    const type = MIME[extname(target)] || "application/octet-stream";
    res.writeHead(200, { "content-type": type });
    res.end(body);
  } catch {
    res.writeHead(500);
    res.end("server error");
  }
});

let shuttingDown = false;

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

const parentPid = process.ppid;
const parentWatch = setInterval(() => {
  try {
    process.kill(parentPid, 0);
  } catch {
    shutdown();
  }
}, 250);
parentWatch.unref();

server.listen(PORT, "127.0.0.1", () => {
  console.log(`serving ${ROOT} at http://127.0.0.1:${PORT}`);
});
