import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { karakeepSettings } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";
import {
  DEFAULT_KARAKEEP_URL,
  getKarakeepConfig,
  karakeepFetch,
  normalizeBaseUrl,
} from "@/lib/karakeep";

const updateSchema = z.object({
  baseUrl: z.string().trim().url().optional(),
  apiKey: z.string().trim().optional(),
  clearApiKey: z.boolean().optional(),
});

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const config = await getKarakeepConfig(user.id);

  return NextResponse.json({
    baseUrl: config.baseUrl,
    hasKey: Boolean(config.apiKey),
    source: config.source,
    keyPreview: config.apiKey
      ? `${config.apiKey.slice(0, 6)}••••${config.apiKey.slice(-4)}`
      : null,
  });
}

export async function PUT(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Karakeep settings payload." },
      { status: 400 }
    );
  }

  const existing = await db
    .select()
    .from(karakeepSettings)
    .where(eq(karakeepSettings.userId, user.id))
    .get();

  const nextUrl = parsed.data.baseUrl
    ? normalizeBaseUrl(parsed.data.baseUrl)
    : existing?.baseUrl || DEFAULT_KARAKEEP_URL;

  const nextKey = parsed.data.clearApiKey
    ? null
    : parsed.data.apiKey !== undefined && parsed.data.apiKey.length > 0
      ? parsed.data.apiKey
      : (existing?.apiKey ?? null);

  const now = Date.now();

  if (existing) {
    await db
      .update(karakeepSettings)
      .set({
        baseUrl: nextUrl,
        apiKey: nextKey,
        updatedAt: now,
      })
      .where(eq(karakeepSettings.userId, user.id));
  } else {
    await db.insert(karakeepSettings).values({
      userId: user.id,
      baseUrl: nextUrl,
      apiKey: nextKey,
      updatedAt: now,
    });
  }

  const config = await getKarakeepConfig(user.id);

  return NextResponse.json({
    ok: true,
    baseUrl: config.baseUrl,
    hasKey: Boolean(config.apiKey),
    source: config.source,
    keyPreview: config.apiKey
      ? `${config.apiKey.slice(0, 6)}••••${config.apiKey.slice(-4)}`
      : null,
  });
}

export async function POST() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const config = await getKarakeepConfig(user.id);
  if (!config.apiKey) {
    return NextResponse.json(
      { ok: false, error: "Karakeep API key is not configured." },
      { status: 400 }
    );
  }

  try {
    const res = await karakeepFetch(config, "/users/me");
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { ok: false, error: `Karakeep returned ${res.status}: ${text.slice(0, 140)}` },
        { status: 502 }
      );
    }
    const profile = await res.json().catch(() => null);
    return NextResponse.json({ ok: true, profile });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to reach Karakeep.",
      },
      { status: 502 }
    );
  }
}
