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
