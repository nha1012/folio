import dns from "node:dns/promises";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { karakeepSettings } from "@/db/schema";

export const DEFAULT_KARAKEEP_URL = "https://karakeep.129.80.143.125.sslip.io";

export interface KarakeepConfig {
  baseUrl: string;
  apiKey: string | null;
  source: "user" | "env" | "none";
}

export interface KarakeepTag {
  id: string;
  name: string;
  attachedBy?: "ai" | "human";
  numBookmarks?: number;
}

export interface KarakeepList {
  id: string;
  name: string;
  icon: string;
  parentId?: string | null;
}

export interface KarakeepBookmark {
  id: string;
  createdAt: string;
  modifiedAt?: string | null;
  title?: string | null;
  archived: boolean;
  favourited: boolean;
  taggingStatus?: string | null;
  summarizationStatus?: string | null;
  note?: string | null;
  summary?: string | null;
  tags: KarakeepTag[];
  content: {
    type: "link" | "text" | "asset" | "unknown";
    url?: string;
    title?: string | null;
    description?: string | null;
    imageUrl?: string | null;
    imageAssetId?: string | null;
    screenshotAssetId?: string | null;
    favicon?: string | null;
    htmlContent?: string | null;
    text?: string | null;
    assetType?: "image" | "pdf";
    assetId?: string;
    fileName?: string | null;
  };
  assets?: Array<{
    id: string;
    assetType: string;
  }>;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export async function getKarakeepConfig(userId: string): Promise<KarakeepConfig> {
  const row = await db
    .select()
    .from(karakeepSettings)
    .where(eq(karakeepSettings.userId, userId))
    .get();

  const envUrl = process.env.KARAKEEP_BASE_URL?.trim();
  const envKey = process.env.KARAKEEP_API_KEY?.trim() || null;

  const baseUrl = normalizeBaseUrl(
    row?.baseUrl?.trim() || envUrl || DEFAULT_KARAKEEP_URL
  );
  const userKey = row?.apiKey?.trim() || null;
  const apiKey = userKey || envKey;

  return {
    baseUrl,
    apiKey,
    source: userKey ? "user" : envKey ? "env" : "none",
  };
}

export async function karakeepFetch(
  config: KarakeepConfig,
  path: string,
  init?: RequestInit
): Promise<Response> {
  if (!config.apiKey) {
    throw new Error("Karakeep API key is not configured.");
  }

  const url = `${config.baseUrl}/api/v1${path.startsWith("/") ? path : `/${path}`}`;
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${config.apiKey}`);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  return fetch(url, {
    ...init,
    headers,
    cache: "no-store",
  });
}

async function renderHtmlToPdfBuffer(html: string): Promise<Buffer> {
  const chromeHost = process.env.KARAKEEP_CHROME_HOST?.trim() || "karakeep-chrome";
  const chromePort = process.env.KARAKEEP_CHROME_PORT?.trim() || "9222";
  const { address: chromeIp } = await dns.lookup(chromeHost, { family: 4 });

  const target = (await fetch(
    `http://${chromeIp}:${chromePort}/json/new?about:blank`,
    { method: "PUT" }
  ).then((r) => r.json())) as { id: string; webSocketDebuggerUrl: string };

  const wsUrl = target.webSocketDebuggerUrl
    .replace("127.0.0.1:9223", `${chromeIp}:${chromePort}`)
    .replace("localhost:9223", `${chromeIp}:${chromePort}`)
    .replace("127.0.0.1:9222", `${chromeIp}:${chromePort}`);

  try {
    const pdfBase64 = await new Promise<string>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let msgId = 0;
      const pending = new Map<
        number,
        { res: (v: unknown) => void; rej: (e: Error) => void }
      >();

      const send = (method: string, params: Record<string, unknown> = {}) =>
        new Promise<unknown>((res, rej) => {
          const id = ++msgId;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });

      const timer = setTimeout(() => {
        ws.close();
        reject(new Error("Chrome CDP timeout"));
      }, 25000);

      ws.addEventListener("message", (ev) => {
        const msg = JSON.parse(String(ev.data)) as {
          id?: number;
          error?: { message?: string };
          result?: unknown;
        };
        if (msg.id && pending.has(msg.id)) {
          const { res, rej } = pending.get(msg.id)!;
          pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || "CDP error"));
          else res(msg.result);
        }
      });

      ws.addEventListener("error", () => {
        clearTimeout(timer);
        reject(new Error("Chrome CDP WebSocket error"));
      });

      ws.addEventListener("open", async () => {
        try {
          await send("Page.enable");
          const frameResult = (await send("Page.getFrameTree")) as {
            frameTree: { frame: { id: string } };
          };
          await send("Page.setDocumentContent", {
            frameId: frameResult.frameTree.frame.id,
            html,
          });
          await new Promise((r) => setTimeout(r, 450));
          await send("Runtime.evaluate", {
            expression: `(() => {
              const selectors = [
                '[role="tabpanel"]',
                '.tab-content',
                '.tab-pane',
                '.tab-panel',
                '[data-tab-content]',
                '[data-panel]',
                '[id*="tab"]',
                'section.hidden',
                'div.hidden'
              ];
              document.querySelectorAll(selectors.join(',')).forEach((el) => {
                if (el.closest('nav, header, .modal, [role="dialog"]')) return;
                el.classList.remove('hidden');
                el.removeAttribute('hidden');
                el.style.display = 'block';
                el.style.visibility = 'visible';
                el.style.opacity = '1';
                el.style.height = 'auto';
                el.style.overflow = 'visible';
                el.style.marginTop = '16px';
              });
            })()`,
          });
          await new Promise((r) => setTimeout(r, 200));
          const pdf = (await send("Page.printToPDF", {
            printBackground: true,
            preferCSSPageSize: true,
            marginTop: 0.4,
            marginBottom: 0.4,
            marginLeft: 0.4,
            marginRight: 0.4,
          })) as { data: string };
          clearTimeout(timer);
          ws.close();
          resolve(pdf.data);
        } catch (err) {
          clearTimeout(timer);
          ws.close();
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    });

    return Buffer.from(pdfBase64, "base64");
  } finally {
    await fetch(`http://${chromeIp}:${chromePort}/json/close/${target.id}`).catch(
      () => {}
    );
  }
}

export async function syncFolioDocToKarakeepPdf(
  userId: string,
  doc: {
    id: string;
    title: string;
    htmlContent: string;
    isFavorite?: boolean;
    tagNames?: string[];
  }
): Promise<void> {
  try {
    const config = await getKarakeepConfig(userId);
    if (!config.apiKey) return;

    const pdfBuf = await renderHtmlToPdfBuffer(doc.htmlContent);
    const safeName =
      (doc.title || "note").replace(/[/\\?%*:|"<>]/g, "-").slice(0, 80) + ".pdf";

    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(pdfBuf)], { type: "application/pdf" }), safeName);

    const assetRes = await fetch(`${config.baseUrl}/api/v1/assets`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.apiKey}` },
      body: form,
      cache: "no-store",
    });
    if (!assetRes.ok) return;
    const asset = (await assetRes.json()) as { assetId?: string };
    if (!asset.assetId) return;

    const folioPublicUrl =
      process.env.COOLIFY_URL?.trim() || "https://folio.129.80.143.125.sslip.io";
    const bmRes = await karakeepFetch(config, "/bookmarks", {
      method: "POST",
      body: JSON.stringify({
        type: "asset",
        assetType: "pdf",
        assetId: asset.assetId,
        fileName: safeName,
        title: doc.title,
        note: `folio_id:${doc.id}\n${folioPublicUrl}`,
        favourited: Boolean(doc.isFavorite),
      }),
    });
    if (!bmRes.ok) return;
    const created = (await bmRes.json()) as { id?: string };

    const allTags = Array.from(new Set(["folio", ...(doc.tagNames || [])]))
      .map((n) => n.trim())
      .filter(Boolean);

    if (created.id && allTags.length > 0) {
      await karakeepFetch(config, `/bookmarks/${encodeURIComponent(created.id)}/tags`, {
        method: "POST",
        body: JSON.stringify({ tags: allTags.map((tagName) => ({ tagName })) }),
      });
    }
  } catch (err) {
    console.error("[karakeep-sync] Failed to sync PDF:", err);
  }
}
