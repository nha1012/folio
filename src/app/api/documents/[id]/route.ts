import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import {
  documents,
  documentTags,
  documentVersions,
  workspaces,
} from "@/db/schema";
import { getTagsMapForDocuments, requireAuth } from "@/lib/api-helpers";
import { createPreviewToken } from "@/lib/auth";
import { extractPlainTextFromHtml } from "@/lib/utils";

const patchDocSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  htmlContent: z.string().optional(),
  folderId: z.string().nullable().optional(),
  isFavorite: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  isRead: z.boolean().optional(),
  allowExternalNetwork: z.boolean().optional(),
  deletedAt: z.number().nullable().optional(),
  tagIds: z.array(z.string()).optional(),
  createVersion: z.boolean().optional(),
  versionNote: z.string().max(120).optional(),
});

async function getOwnedDocument(userId: string, docId: string) {
  const row = await db
    .select({ doc: documents })
    .from(documents)
    .innerJoin(workspaces, eq(documents.workspaceId, workspaces.id))
    .where(and(eq(documents.id, docId), eq(workspaces.userId, userId)))
    .get();
  return row?.doc ?? null;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const doc = await getOwnedDocument(user.id, id);
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const markRead = searchParams.get("markRead") === "true";
  const nextIsRead = markRead ? true : doc.isRead;

  const now = Date.now();
  await db
    .update(documents)
    .set({
      lastViewedAt: now,
      ...(markRead && !doc.isRead ? { isRead: true } : {}),
    })
    .where(eq(documents.id, id));

  const tagsMap = await getTagsMapForDocuments([id]);
  const previewToken = createPreviewToken(doc.id, doc.allowExternalNetwork);

  return NextResponse.json({
    document: {
      id: doc.id,
      workspaceId: doc.workspaceId,
      folderId: doc.folderId,
      title: doc.title,
      htmlContent: doc.htmlContent,
      isFavorite: doc.isFavorite,
      isArchived: doc.isArchived,
      isRead: nextIsRead,
      allowExternalNetwork: doc.allowExternalNetwork,
      byteSize: doc.byteSize,
      deletedAt: doc.deletedAt,
      lastViewedAt: now,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      tags: tagsMap.get(id) ?? [],
      previewToken,
    },
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = await getOwnedDocument(user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchDocSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400 }
    );
  }

  const now = Date.now();
  const nextHtml = parsed.data.htmlContent ?? existing.htmlContent;
  const nextTitle = parsed.data.title ?? existing.title;
  const htmlChanged =
    parsed.data.htmlContent !== undefined &&
    parsed.data.htmlContent !== existing.htmlContent;

  const updates = {
    title: nextTitle,
    htmlContent: nextHtml,
    plainText: htmlChanged
      ? extractPlainTextFromHtml(nextHtml)
      : existing.plainText,
    byteSize: htmlChanged ? Buffer.byteLength(nextHtml, "utf8") : existing.byteSize,
    folderId:
      parsed.data.folderId !== undefined ? parsed.data.folderId : existing.folderId,
    isFavorite: parsed.data.isFavorite ?? existing.isFavorite,
    isArchived: parsed.data.isArchived ?? existing.isArchived,
    isRead: parsed.data.isRead ?? existing.isRead,
    allowExternalNetwork:
      parsed.data.allowExternalNetwork ?? existing.allowExternalNetwork,
    deletedAt:
      parsed.data.deletedAt !== undefined ? parsed.data.deletedAt : existing.deletedAt,
    updatedAt: now,
  };

  await db.update(documents).set(updates).where(eq(documents.id, id));

  if (parsed.data.tagIds !== undefined) {
    await db.delete(documentTags).where(eq(documentTags.documentId, id));
    if (parsed.data.tagIds.length > 0) {
      await db
        .insert(documentTags)
        .values(parsed.data.tagIds.map((tagId) => ({ documentId: id, tagId })))
        .onConflictDoNothing();
    }
  }

  // Create version snapshot if requested explicitly OR if HTML changed and > 2 minutes since last snapshot
  if (parsed.data.createVersion || htmlChanged) {
    const latestVersion = await db
      .select({ createdAt: documentVersions.createdAt })
      .from(documentVersions)
      .where(eq(documentVersions.documentId, id))
      .orderBy(desc(documentVersions.createdAt))
      .limit(1)
      .get();

    const shouldSnapshot =
      parsed.data.createVersion ||
      !latestVersion ||
      now - latestVersion.createdAt > 1000 * 60 * 2;

    if (shouldSnapshot) {
      await db.insert(documentVersions).values({
        id: nanoid(),
        documentId: id,
        title: nextTitle,
        htmlContent: nextHtml,
        byteSize: updates.byteSize,
        note: parsed.data.versionNote ?? (parsed.data.createVersion ? "Manual snapshot" : "Auto-saved"),
        createdAt: now,
      });
    }
  }

  const tagsMap = await getTagsMapForDocuments([id]);
  const previewToken = createPreviewToken(id, updates.allowExternalNetwork);

  return NextResponse.json({
    document: {
      ...existing,
      ...updates,
      tags: tagsMap.get(id) ?? [],
      previewToken,
    },
  });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = await getOwnedDocument(user.id, id);
  if (!existing) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const permanent = searchParams.get("permanent") === "true" || existing.deletedAt !== null;

  if (permanent) {
    await db.delete(documents).where(eq(documents.id, id));
    return NextResponse.json({ ok: true, permanent: true });
  }

  await db
    .update(documents)
    .set({ deletedAt: Date.now(), updatedAt: Date.now() })
    .where(eq(documents.id, id));

  return NextResponse.json({ ok: true, permanent: false });
}
