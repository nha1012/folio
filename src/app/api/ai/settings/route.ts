import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiSettings } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const updateSchema = z.object({
  geminiApiKey: z.string().trim().optional(),
  clearApiKey: z.boolean().optional(),
  geminiModel: z.string().trim().min(1).max(80).optional(),
});

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const row = await db
    .select()
    .from(aiSettings)
    .where(eq(aiSettings.userId, user.id))
    .get();

  const envKey = process.env.GEMINI_API_KEY?.trim() || null;
  const activeKey = row?.geminiApiKey?.trim() || envKey;

  return NextResponse.json({
    hasKey: Boolean(activeKey),
    source: row?.geminiApiKey ? "user" : envKey ? "env" : "none",
    keyPreview: activeKey ? `${activeKey.slice(0, 6)}••••${activeKey.slice(-4)}` : null,
    model: row?.geminiModel || DEFAULT_MODEL,
  });
}

export async function PUT(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid AI settings payload." }, { status: 400 });
  }

  const existing = await db
    .select()
    .from(aiSettings)
    .where(eq(aiSettings.userId, user.id))
    .get();

  const nextKey = parsed.data.clearApiKey
    ? null
    : parsed.data.geminiApiKey !== undefined && parsed.data.geminiApiKey.length > 0
      ? parsed.data.geminiApiKey
      : (existing?.geminiApiKey ?? null);

  const nextModel = parsed.data.geminiModel || existing?.geminiModel || DEFAULT_MODEL;
  const now = Date.now();

  if (existing) {
    await db
      .update(aiSettings)
      .set({
        geminiApiKey: nextKey,
        geminiModel: nextModel,
        updatedAt: now,
      })
      .where(eq(aiSettings.userId, user.id));
  } else {
    await db.insert(aiSettings).values({
      userId: user.id,
      geminiApiKey: nextKey,
      geminiModel: nextModel,
      updatedAt: now,
    });
  }

  const envKey = process.env.GEMINI_API_KEY?.trim() || null;
  const activeKey = nextKey || envKey;

  return NextResponse.json({
    ok: true,
    hasKey: Boolean(activeKey),
    source: nextKey ? "user" : envKey ? "env" : "none",
    keyPreview: activeKey ? `${activeKey.slice(0, 6)}••••${activeKey.slice(-4)}` : null,
    model: nextModel,
  });
}
