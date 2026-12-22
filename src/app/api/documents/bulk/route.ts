import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { documents, documentTags, workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";

const bulkSchema = z.object({
  documentIds: z.array(z.string()).min(1),
  action: z.enum([
    "favorite",
    "unfavorite",
    "markRead",
    "markUnread",
    "archive",
    "unarchive",
    "trash",
    "restore",
    "delete",
    "move",
    "addTag",
    "removeTag",
  ]),
  folderId: z.string().nullable().optional(),
  tagId: z.string().optional(),
});

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json();
  const parsed = bulkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid bulk request." }, { status: 400 });
  }

  // Verify ownership of all target documents
  const owned = await db
    .select({ id: documents.id })
    .from(documents)
    .innerJoin(workspaces, eq(documents.workspaceId, workspaces.id))
    .where(
      and(
        inArray(documents.id, parsed.data.documentIds),
        eq(workspaces.userId, user.id)
      )
    );

  const ids = owned.map((r) => r.id);
  if (ids.length === 0) {
    return NextResponse.json({ updated: 0 });
  }

  const now = Date.now();
  switch (parsed.data.action) {
    case "favorite":
      await db
        .update(documents)
        .set({ isFavorite: true, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "unfavorite":
      await db
        .update(documents)
        .set({ isFavorite: false, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "markRead":
      await db
        .update(documents)
        .set({ isRead: true, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "markUnread":
      await db
        .update(documents)
        .set({ isRead: false, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "archive":
      await db
        .update(documents)
        .set({ isArchived: true, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "unarchive":
      await db
        .update(documents)
        .set({ isArchived: false, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "trash":
      await db
        .update(documents)
        .set({ deletedAt: now, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "restore":
      await db
        .update(documents)
        .set({ deletedAt: null, isArchived: false, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "delete":
      await db.delete(documents).where(inArray(documents.id, ids));
      break;
    case "move":
      await db
        .update(documents)
        .set({ folderId: parsed.data.folderId ?? null, updatedAt: now })
        .where(inArray(documents.id, ids));
      break;
    case "addTag":
      if (parsed.data.tagId) {
        await db
          .insert(documentTags)
          .values(ids.map((documentId) => ({ documentId, tagId: parsed.data.tagId! })))
          .onConflictDoNothing();
      }
      break;
    case "removeTag":
      if (parsed.data.tagId) {
        await db
          .delete(documentTags)
          .where(
            and(
              inArray(documentTags.documentId, ids),
              eq(documentTags.tagId, parsed.data.tagId)
            )
          );
      }
      break;
  }

  return NextResponse.json({ updated: ids.length });
}
