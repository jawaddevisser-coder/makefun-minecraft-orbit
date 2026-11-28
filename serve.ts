// ORBIT dev server: serves this folder as plain static files on http://localhost:8080.
// No dependencies, no bundling, no network access at runtime.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "game");
const PORT = Number(process.env.PORT ?? 8080);

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
};

function resolveUrl(urlPath: string): string | null {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  let rel = clean === "/" ? "/index.html" : clean;
  if (rel.endsWith("/")) rel += "index.html";
  if (!path.extname(rel)) rel = rel.replace(/\/?$/, "/index.html");
  const absolute = path.resolve(ROOT, "." + rel);
  if (!absolute.startsWith(ROOT)) return null;
  return absolute;
}

const server = http.createServer((req, res) => {
  const file = resolveUrl(req.url ?? "/");
  if (!file) {
    res.writeHead(403).end("forbidden");
    return;
  }
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("not found: " + (req.url ?? "/"));
      return;
    }
    res.writeHead(200, {
      "content-type": TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
      "content-length": stat.size,
      "cache-control": "no-store",
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log(`ORBIT serving ${ROOT} at http://localhost:${PORT}/`);
});
