/**
 * PetitMeow 官网本地预览服务器（npm run preview）。
 * - 支持 PORT 环境变量（默认 4173）、自动解析目录 index.html 与 404.html；
 * - 将 /api/github-live.json 与 /api/latest-release.json 映射至 dist/release.json；
 * - 对非法 URL 编码返回 400，并用 path.relative() 严格防兄弟前缀目录越界。
 */

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseReleaseDownloadProxyPath } from "../src/worker.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(__dirname, "..", "dist");
const PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
};

async function isFile(p) {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

function isInsideDist(targetPath) {
  const rel = path.relative(DIST, targetPath);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

const server = http.createServer(async (req, res) => {
  try {
    let url;
    try {
      url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
    } catch {
      res.writeHead(400, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      res.end("Bad Request");
      return;
    }

    // 在 decodeURIComponent 之前直接复用生产 worker.mjs 严格路径校验，保证本地与边缘 1:1 一致
    if (url.pathname.startsWith("/dl/")) {
      const parsedDl = parseReleaseDownloadProxyPath(url.pathname);
      if (parsedDl) {
        res.writeHead(302, {
          ...SECURITY_HEADERS,
          Location: parsedDl.upstreamUrl,
          "Cache-Control": "no-store",
        });
        res.end();
      } else {
        res.writeHead(400, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
        res.end("Bad Request");
      }
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      res.end("Bad Request");
      return;
    }

    if (
      pathname === "/api/github-live.json" ||
      pathname === "/api/latest-release.json" ||
      pathname === "/api/releases"
    ) {
      pathname = "/release.json";
    }

    if (pathname.includes("\0") || pathname.includes("\\")) {
      res.writeHead(400, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      res.end("Bad Request");
      return;
    }

    const normalized = path.posix.normalize(pathname);
    const candidate = path.resolve(DIST, normalized.replace(/^\/+/, ""));

    if (!isInsideDist(candidate)) {
      res.writeHead(403, { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }

    let filePath = null;
    if (await isFile(candidate)) {
      filePath = candidate;
    } else {
      const idxCandidate = path.join(candidate, "index.html");
      if (isInsideDist(idxCandidate) && (await isFile(idxCandidate))) {
        filePath = idxCandidate;
      }
    }

    if (filePath) {
      const ext = path.extname(filePath).toLowerCase();
      const content = await readFile(filePath);
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      });
      res.end(content);
      return;
    }

    const notFound = path.join(DIST, "404.html");
    if (await isFile(notFound)) {
      res.writeHead(404, {
        ...SECURITY_HEADERS,
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(await readFile(notFound));
      return;
    }

    res.writeHead(404, {
      ...SECURITY_HEADERS,
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end("404 Not Found");
  } catch (err) {
    console.error("[preview] Request error:", err);
    if (!res.headersSent) {
      res.writeHead(500, {
        ...SECURITY_HEADERS,
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
    }
    if (!res.writableEnded) {
      res.end("500 Internal Server Error");
    }
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[preview] PetitMeow website listening at http://127.0.0.1:${PORT}/`);
});
