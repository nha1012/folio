import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import {
  documents,
  documentTags,
  documentVersions,
  folders,
  tags,
  workspaces,
} from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";
import { extractPlainTextFromHtml } from "@/lib/utils";

const backupSchema = z.object({
  version: z.number().optional(),
  workspaces: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      icon: z.string().optional(),
      defaultAllowExternalNetwork: z.boolean().optional(),
    })
  ),
  folders: z
    .array(
      z.object({
        id: z.string(),
        workspaceId: z.string(),
        parentId: z.string().nullable().optional(),
        name: z.string(),
        sortOrder: z.number().optional(),
      })
    )
    .default([]),
  tags: z
    .array(
      z.object({
        id: z.string(),
        workspaceId: z.string(),
        name: z.string(),
        color: z.string().optional(),
      })
    )
    .default([]),
  documents: z
    .array(
      z.object({
        id: z.string(),
        workspaceId: z.string(),
        folderId: z.string().nullable().optional(),
        title: z.string(),
        htmlContent: z.string(),
        isFavorite: z.boolean().optional(),
        isArchived: z.boolean().optional(),
        allowExternalNetwork: z.boolean().optional(),
        deletedAt: z.number().nullable().optional(),
      })
    )
    .default([]),
  documentTags: z
    .array(z.object({ documentId: z.string(), tagId: z.string() }))
    .default([]),
  documentVersions: z
    .array(
      z.object({
        documentId: z.string(),
        title: z.string(),
        htmlContent: z.string(),
        note: z.string().nullable().optional(),
        createdAt: z.number().optional(),
      })
    )
    .default([]),
});

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json().catch(() => null);
  const parsed = backupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Folio backup JSON format." },
      { status: 400 }
    );
  }

  const now = Date.now();
  const wsMap = new Map<string, string>();
  const folderMap = new Map<string, string>();
  const tagMap = new Map<string, string>();
  const docMap = new Map<string, string>();

  // 1. Create restored workspaces with new IDs (non-destructive merge)
  for (const ws of parsed.data.workspaces) {
    const newId = nanoid();
    wsMap.set(ws.id, newId);
    await db.insert(workspaces).values({
      id: newId,
      userId: user.id,
      name: `${ws.name} (Restored)`,
      icon: ws.icon || ws.name.charAt(0).toUpperCase(),
      defaultAllowExternalNetwork: ws.defaultAllowExternalNetwork ?? false,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 2. Pre-assign folder IDs to preserve nested hierarchy
  for (const f of parsed.data.folders) {
    folderMap.set(f.id, nanoid());
  }
  for (const f of parsed.data.folders) {
    const newWsId = wsMap.get(f.workspaceId);
    const newId = folderMap.get(f.id);
    if (!newWsId || !newId) continue;
    await db.insert(folders).values({
      id: newId,
      workspaceId: newWsId,
      parentId: f.parentId ? folderMap.get(f.parentId) ?? null : null,
      name: f.name,
      sortOrder: f.sortOrder ?? 0,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 3. Tags
  for (const t of parsed.data.tags) {
    const newWsId = wsMap.get(t.workspaceId);
    if (!newWsId) continue;
    const newId = nanoid();
    tagMap.set(t.id, newId);
    await db.insert(tags).values({
      id: newId,
      workspaceId: newWsId,
      name: t.name,
      color: t.color || "#6366f1",
      createdAt: now,
    });
  }

  // 4. Documents
  for (const d of parsed.data.documents) {
    const newWsId = wsMap.get(d.workspaceId);
    if (!newWsId) continue;
    const newId = nanoid();
    docMap.set(d.id, newId);
    const byteSize = Buffer.byteLength(d.htmlContent, "utf8");
    await db.insert(documents).values({
      id: newId,
      workspaceId: newWsId,
      folderId: d.folderId ? folderMap.get(d.folderId) ?? null : null,
      title: d.title,
      htmlContent: d.htmlContent,
      plainText: extractPlainTextFromHtml(d.htmlContent),
      isFavorite: d.isFavorite ?? false,
      isArchived: d.isArchived ?? false,
      allowExternalNetwork: d.allowExternalNetwork ?? false,
      byteSize,
      deletedAt: d.deletedAt ?? null,
      lastViewedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }

  // 5. Document tags
  for (const dt of parsed.data.documentTags) {
    const newDocId = docMap.get(dt.documentId);
    const newTagId = tagMap.get(dt.tagId);
    if (newDocId && newTagId) {
      await db
        .insert(documentTags)
        .values({ documentId: newDocId, tagId: newTagId })
        .onConflictDoNothing();
    }
  }

  // 6. Document versions
  for (const v of parsed.data.documentVersions) {
    const newDocId = docMap.get(v.documentId);
    if (!newDocId) continue;
    await db.insert(documentVersions).values({
      id: nanoid(),
      documentId: newDocId,
      title: v.title,
      htmlContent: v.htmlContent,
      byteSize: Buffer.byteLength(v.htmlContent, "utf8"),
      note: v.note ?? "Restored snapshot",
      createdAt: v.createdAt ?? now,
    });
  }

  return NextResponse.json({
    ok: true,
    restoredWorkspaces: wsMap.size,
    restoredDocuments: docMap.size,
  });
}
