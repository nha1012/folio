import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { eq, and, gt } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { users, sessions, apiKeys, workspaces, folders, documents, tags, documentTags, documentVersions } from "@/db/schema";
import { extractPlainTextFromHtml } from "@/lib/utils";

export const SESSION_COOKIE_NAME = "folio_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

function getSigningSecret(): string {
  return (
    process.env.FOLIO_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "folio-local-dev-secret-change-in-production"
  );
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: number }> {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = sha256(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  await db.insert(sessions).values({
    id: nanoid(),
    userId,
    tokenHash,
    expiresAt,
    createdAt: now,
  });

  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: number) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  authMethod: "session" | "api_key";
}

export async function getAuthUser(): Promise<AuthUser | null> {
  // 1. Check Bearer / X-API-Key header for REST API / n8n integration
  const headerStore = await headers();
  const authHeader = headerStore.get("authorization");
  const apiKeyHeader = headerStore.get("x-api-key");

  let rawKey: string | null = null;
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    rawKey = authHeader.slice(7).trim();
  } else if (apiKeyHeader) {
    rawKey = apiKeyHeader.trim();
  }

  if (rawKey && rawKey.startsWith("folio_")) {
    const keyHash = sha256(rawKey);
    const keyRow = await db
      .select({
        keyId: apiKeys.id,
        userId: users.id,
        email: users.email,
        name: users.name,
      })
      .from(apiKeys)
      .innerJoin(users, eq(apiKeys.userId, users.id))
      .where(eq(apiKeys.keyHash, keyHash))
      .get();

    if (keyRow) {
      await db
        .update(apiKeys)
        .set({ lastUsedAt: Date.now() })
        .where(eq(apiKeys.id, keyRow.keyId));

      return {
        id: keyRow.userId,
        email: keyRow.email,
        name: keyRow.name,
        authMethod: "api_key",
      };
    }
    return null;
  }

  // 2. Check HTTP-only session cookie
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionToken) return null;

  const now = Date.now();
  const row = await db
    .select({
      userId: users.id,
      email: users.email,
      name: users.name,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, sha256(sessionToken)), gt(sessions.expiresAt, now)))
    .get();

  if (!row) return null;

  return {
    id: row.userId,
    email: row.email,
    name: row.name,
    authMethod: "session",
  };
}

export function createPreviewToken(documentId: string, allowExternalNetwork: boolean): string {
  const exp = Date.now() + 1000 * 60 * 30; // 30 minutes
  const payload = Buffer.from(
    JSON.stringify({ id: documentId, net: allowExternalNetwork ? 1 : 0, exp })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyPreviewToken(
  token: string
): { id: string; net: boolean } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getSigningSecret())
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

export async function seedInitialWorkspaceForUser(userId: string) {
  const now = Date.now();
  const workspaceId = nanoid();

  await db.insert(workspaces).values({
    id: workspaceId,
    userId,
    name: "Personal",
    icon: "P",
    defaultAllowExternalNetwork: false,
    createdAt: now,
    updatedAt: now,
  });

  const folderAiId = nanoid();
  const folderSpecsId = nanoid();
  const folderVisualsId = nanoid();

  await db.insert(folders).values([
    {
      id: folderAiId,
      workspaceId,
      parentId: null,
      name: "AI Artifacts",
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: folderVisualsId,
      workspaceId,
      parentId: folderAiId,
      name: "Interactive Charts",
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: folderSpecsId,
      workspaceId,
      parentId: null,
      name: "Architecture & Specs",
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  const tagCanvasId = nanoid();
  const tagInteractiveId = nanoid();
  const tagReferenceId = nanoid();

  await db.insert(tags).values([
    { id: tagCanvasId, workspaceId, name: "gemini-canvas", color: "#6366f1", createdAt: now },
    { id: tagInteractiveId, workspaceId, name: "interactive", color: "#10b981", createdAt: now },
    { id: tagReferenceId, workspaceId, name: "reference", color: "#64748b", createdAt: now },
  ]);

  const welcomeHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to Folio — Interactive HTML Sandbox</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 28px;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif;
      background: #ffffff;
      color: #17181c;
      line-height: 1.55;
    }
    @media (prefers-color-scheme: dark) {
      body { background: #0f1014; color: #eef0f4; }
      .panel { background: #16181e; border-color: #262934; }
      .muted { color: #8c92a0; }
      button { background: #1f222c; color: #eef0f4; border-color: #323644; }
      button:hover { background: #292d3a; }
    }
    .container { max-width: 780px; margin: 0 auto; }
    h1 { font-size: 22px; font-weight: 600; letter-spacing: -0.02em; margin: 0 0 8px; }
    p { font-size: 14px; margin: 0 0 20px; }
    .muted { color: #646974; }
    .panel {
      border: 1px solid #e4e6eb;
      border-radius: 8px;
      padding: 20px;
      margin-bottom: 16px;
      background: #fafbfc;
    }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    button {
      font: inherit;
      font-size: 13px;
      padding: 6px 12px;
      border-radius: 6px;
      border: 1px solid #d5d8e0;
      background: #ffffff;
      color: #17181c;
      cursor: pointer;
    }
    button:hover { background: #f2f3f6; }
    svg { width: 100%; height: 140px; display: block; margin-top: 14px; }
    .stat { font-size: 12px; font-family: ui-monospace, SFMono-Regular, monospace; color: #5e6ad2; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Welcome to Folio</h1>
    <p class="muted">This document is rendered verbatim inside an isolated sandboxed iframe. Embedded CSS, JavaScript, and SVG work natively without touching Folio's stylesheet or cookies.</p>

    <div class="panel">
      <div class="row">
        <strong>Interactive SVG Latency Simulator</strong>
        <div>
          <button id="randomize">Regenerate Series</button>
          <span class="stat" id="avg" style="margin-left: 10px;"></span>
        </div>
      </div>
      <svg id="chart" viewBox="0 0 600 140" preserveAspectRatio="none"></svg>
    </div>

    <div class="panel">
      <strong>Sandbox Isolation Check</strong>
      <p class="muted" style="margin: 6px 0 0; font-size: 13px;" id="isolation-status">Checking...</p>
    </div>
  </div>

  <script>
    const chart = document.getElementById("chart");
    const avgEl = document.getElementById("avg");

    function renderSeries() {
      const points = Array.from({ length: 24 }, () => 18 + Math.round(Math.random() * 88));
      const avg = Math.round(points.reduce((a, b) => a + b, 0) / points.length);
      avgEl.textContent = "p50: " + avg + "ms";
      const step = 600 / (points.length - 1);
      const path = points.map((v, i) => (i === 0 ? "M" : "L") + (i * step).toFixed(1) + "," + (130 - v).toFixed(1)).join(" ");
      const dots = points.map((v, i) => '<circle cx="' + (i * step).toFixed(1) + '" cy="' + (130 - v).toFixed(1) + '" r="2.6" fill="#5e6ad2" />').join("");
      chart.innerHTML =
        '<path d="' + path + '" fill="none" stroke="#5e6ad2" stroke-width="2" stroke-linejoin="round" />' + dots;
    }

    document.getElementById("randomize").addEventListener("click", renderSeries);
    renderSeries();

    const status = document.getElementById("isolation-status");
    try {
      const parentDoc = window.parent.document;
      status.textContent = "Warning: parent DOM accessible (" + Boolean(parentDoc) + ")";
    } catch (e) {
      status.textContent = "Verified: Isolated opaque origin — parent DOM and application cookies are inaccessible.";
    }
  </script>
</body>
</html>`;

  const docId = nanoid();
  const plainText = extractPlainTextFromHtml(welcomeHtml);
  const byteSize = Buffer.byteLength(welcomeHtml, "utf8");

  await db.insert(documents).values({
    id: docId,
    workspaceId,
    folderId: folderVisualsId,
    title: "Welcome to Folio — Interactive HTML Sandbox",
    htmlContent: welcomeHtml,
    plainText,
    isFavorite: true,
    isArchived: false,
    allowExternalNetwork: false,
    byteSize,
    lastViewedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(documentTags).values([
    { documentId: docId, tagId: tagCanvasId },
    { documentId: docId, tagId: tagInteractiveId },
  ]);

  await db.insert(documentVersions).values({
    id: nanoid(),
    documentId: docId,
    title: "Welcome to Folio — Interactive HTML Sandbox",
    htmlContent: welcomeHtml,
    byteSize,
    note: "Initial version",
    createdAt: now,
  });

  return workspaceId;
}
