import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { folders, workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";

const patchFolderSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  parentId: z.string().nullable().optional(),
  sortOrder: z.number().int().optional(),
});

async function getOwnedFolder(userId: string, folderId: string) {
  const row = await db
    .select({ folder: folders })
    .from(folders)
    .innerJoin(workspaces, eq(folders.workspaceId, workspaces.id))
    .where(and(eq(folders.id, folderId), eq(workspaces.userId, userId)))
    .get();
  return row?.folder ?? null;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = await getOwnedFolder(user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Folder not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchFolderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  // Prevent circular parenting
  if (parsed.data.parentId === id) {
    return NextResponse.json(
      { error: "Folder cannot be its own parent." },
      { status: 400 }
    );
  }

  const updates = {
    name: parsed.data.name ?? existing.name,
    parentId:
      parsed.data.parentId !== undefined ? parsed.data.parentId : existing.parentId,
    sortOrder: parsed.data.sortOrder ?? existing.sortOrder,
    updatedAt: Date.now(),
  };

  await db.update(folders).set(updates).where(eq(folders.id, id));
  return NextResponse.json({ folder: { ...existing, ...updates } });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = await getOwnedFolder(user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Folder not found." }, { status: 404 });
  }

  // Re-parent child folders to deleted folder's parent so nested folders are not orphaned
  await db
    .update(folders)
    .set({ parentId: existing.parentId, updatedAt: Date.now() })
    .where(eq(folders.parentId, id));

  await db.delete(folders).where(eq(folders.id, id));
  return NextResponse.json({ ok: true });
}
