import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import { tags } from "@/db/schema";
import { requireAuth, resolveUserWorkspace } from "@/lib/api-helpers";
import { TAG_COLORS } from "@/lib/utils";

const createTagSchema = z.object({
  workspaceId: z.string().optional(),
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const ws = await resolveUserWorkspace(user.id, searchParams.get("workspaceId"));
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const list = await db
    .select()
    .from(tags)
    .where(eq(tags.workspaceId, ws.id))
    .orderBy(asc(tags.name));

  return NextResponse.json({ tags: list });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json();
  const parsed = createTagSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid tag." }, { status: 400 });
  }

  const ws = await resolveUserWorkspace(user.id, parsed.data.workspaceId);
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const normalized = parsed.data.name.toLowerCase();
  const existing = await db
    .select()
    .from(tags)
    .where(and(eq(tags.workspaceId, ws.id), eq(tags.name, normalized)))
    .get();
  if (existing) {
    return NextResponse.json({ tag: existing });
  }

  const tag = {
    id: nanoid(),
    workspaceId: ws.id,
    name: normalized,
    color:
      parsed.data.color ||
      TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)],
    createdAt: Date.now(),
  };

  await db.insert(tags).values(tag);
  return NextResponse.json({ tag }, { status: 201 });
}
