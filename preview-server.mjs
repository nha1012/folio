import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

function loadBetterSqlite3() {
  try {
    return require("better-sqlite3");
  } catch {
    const pnpmDir = path.join(process.cwd(), "node_modules", ".pnpm");
    if (fs.existsSync(pnpmDir)) {
      const entry = fs
        .readdirSync(pnpmDir)
        .find((d) => d.startsWith("better-sqlite3@"));
      if (entry) {
        return require(path.join(pnpmDir, entry, "node_modules", "better-sqlite3"));
      }
    }
    throw new Error("Unable to locate better-sqlite3 module");
  }
}

const Database = loadBetterSqlite3();

const PORT = Number(process.env.PREVIEW_PORT || 3001);
const DB_PATH = process.env.DATABASE_PATH || "/data/folio.db";
const SECRET =
  process.env.FOLIO_SECRET ||
  process.env.NEXTAUTH_SECRET ||
  "folio-local-dev-secret-change-in-production";

function buildCsp(allowExternalNetwork) {
  if (allowExternalNetwork) {
    return [
      "default-src 'self' https: data: blob:",
      "script-src 'unsafe-inline' 'unsafe-eval' https: data: blob:",
      "style-src 'unsafe-inline' https: data: blob:",
      "img-src https: data: blob:",
      "font-src https: data: blob:",
      "media-src https: data: blob:",
      "connect-src https: data: blob:",
      "worker-src blob: data:",
      "object-src 'none'",
      "base-uri 'none'",
    ].join("; ");
  }

  return [
    "default-src 'none'",
    "script-src 'unsafe-inline' 'unsafe-eval' data: blob:",
    "style-src 'unsafe-inline' data: blob:",
    "img-src data: blob:",
    "font-src data: blob:",
    "media-src data: blob:",
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
  ].join("; ");
}

function verifyToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed.id || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return { id: String(parsed.id), net: Boolean(parsed.net) };
  } catch {
    return null;
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: "ok", service: "folio-preview" }));
    return;
  }

  const match = url.pathname.match(/^\/preview\/([^/]+)$/);
  if (!match) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
    return;
  }

  const verified = verifyToken(match[1]);
  if (!verified) {
    res.writeHead(403, { "Content-Type": "text/plain" });
    res.end("Invalid or expired preview token");
    return;
  }

  let db;
  try {
    db = new Database(DB_PATH, { readonly: true, fileMustExist: true });
    const row = db
      .prepare(
        "SELECT html_content AS htmlContent, allow_external_network AS allowExternalNetwork FROM documents WHERE id = ?"
      )
      .get(verified.id);

    if (!row) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Document not found");
      return;
    }

    const allowNet = verified.net && Boolean(row.allowExternalNetwork);
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": buildCsp(allowNet),
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    });
    res.end(row.htmlContent);
  } catch (err) {
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Preview error");
    console.error("[folio-preview]", err);
  } finally {
    db?.close();
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[folio-preview] Isolated preview origin listening on :${PORT}`);
});
