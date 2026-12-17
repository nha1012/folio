import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";
import { sha256 } from "@/lib/auth";

const createKeySchema = z.object({
  name: z.string().trim().min(1).max(60),
});

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const list = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      lastUsedAt: apiKeys.lastUsedAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.userId, user.id))
    .orderBy(desc(apiKeys.createdAt));

  return NextResponse.json({ apiKeys: list });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json();
  const parsed = createKeySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid key name." }, { status: 400 });
  }

  const secret = `folio_${crypto.randomBytes(24).toString("base64url")}`;
  const keyPrefix = secret.slice(0, 14);
  const now = Date.now();
  const id = nanoid();

  await db.insert(apiKeys).values({
    id,
    userId: user.id,
    name: parsed.data.name,
    keyPrefix,
    keyHash: sha256(secret),
    createdAt: now,
  });

  return NextResponse.json(
    {
      apiKey: {
        id,
        name: parsed.data.name,
        keyPrefix,
        lastUsedAt: null,
        createdAt: now,
      },
      secret,
    },
    { status: 201 }
  );
}
