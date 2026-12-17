import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { tags, workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";

const patchTagSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

async function getOwnedTag(userId: string, tagId: string) {
  const row = await db
    .select({ tag: tags })
    .from(tags)
    .innerJoin(workspaces, eq(tags.workspaceId, workspaces.id))
    .where(and(eq(tags.id, tagId), eq(workspaces.userId, userId)))
    .get();
  return row?.tag ?? null;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = await getOwnedTag(user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Tag not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchTagSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const updates = {
    name: parsed.data.name ? parsed.data.name.toLowerCase() : existing.name,
    color: parsed.data.color ?? existing.color,
  };

  await db.update(tags).set(updates).where(eq(tags.id, id));
  return NextResponse.json({ tag: { ...existing, ...updates } });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = await getOwnedTag(user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Tag not found." }, { status: 404 });
  }

  await db.delete(tags).where(eq(tags.id, id));
  return NextResponse.json({ ok: true });
}
