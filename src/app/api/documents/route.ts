import { NextResponse } from "next/server";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  type SQL,
} from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import { documents, documentTags, documentVersions, folders, tags } from "@/db/schema";
import {
  getTagsMapForDocuments,
  requireAuth,
  resolveUserWorkspace,
} from "@/lib/api-helpers";
import {
  DEFAULT_BLANK_HTML,
  extractHtmlTitle,
  extractPlainTextFromHtml,
  TAG_COLORS,
} from "@/lib/utils";
import { syncFolioDocToKarakeepPdf } from "@/lib/karakeep";

const createDocSchema = z.object({
  workspaceId: z.string().optional(),
  folderId: z.string().nullable().optional(),
  title: z.string().trim().max(200).optional(),
  htmlContent: z.string().optional(),
  isFavorite: z.boolean().optional(),
  isRead: z.boolean().optional(),
  allowExternalNetwork: z.boolean().optional(),
  tagIds: z.array(z.string()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(40)).optional(),
  skipKarakeepSync: z.boolean().optional(),
});

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const ws = await resolveUserWorkspace(user.id, searchParams.get("workspaceId"));
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const filter = searchParams.get("filter") || "all";
  const folderId = searchParams.get("folderId");
  const tagId = searchParams.get("tagId");
  const sort = searchParams.get("sort") || "updatedAt";
  const order = searchParams.get("order") || "desc";
  const includeHtml = searchParams.get("includeHtml") === "true";

  const conditions: SQL[] = [eq(documents.workspaceId, ws.id)];

  if (filter === "trash") {
    conditions.push(isNotNull(documents.deletedAt));
  } else if (filter === "archive") {
    conditions.push(isNull(documents.deletedAt), eq(documents.isArchived, true));
  } else {
    conditions.push(isNull(documents.deletedAt), eq(documents.isArchived, false));
    if (filter === "favorites") {
      conditions.push(eq(documents.isFavorite, true));
    } else if (filter === "unread") {
      conditions.push(eq(documents.isRead, false));
    }
    if (folderId) {
      const wsFolders = await db
        .select({ id: folders.id, parentId: folders.parentId })
        .from(folders)
        .where(eq(folders.workspaceId, ws.id));

      const descendantIds = new Set<string>([folderId]);
      let added = true;
      while (added) {
        added = false;
        for (const f of wsFolders) {
          if (f.parentId && descendantIds.has(f.parentId) && !descendantIds.has(f.id)) {
            descendantIds.add(f.id);
            added = true;
          }
        }
      }

      conditions.push(inArray(documents.folderId, [...descendantIds]));
    }
  }

  if (tagId) {
    const taggedRows = await db
      .select({ documentId: documentTags.documentId })
      .from(documentTags)
      .where(eq(documentTags.tagId, tagId));
    const ids = taggedRows.map((r) => r.documentId);
    if (ids.length === 0) {
      return NextResponse.json({ documents: [] });
    }
    conditions.push(inArray(documents.id, ids));
  }

  const orderByCol =
    sort === "title"
      ? documents.title
      : sort === "createdAt"
        ? documents.createdAt
        : sort === "byteSize"
          ? documents.byteSize
          : filter === "recent"
            ? documents.lastViewedAt
            : documents.updatedAt;

  const rows = await db
    .select({
      id: documents.id,
      workspaceId: documents.workspaceId,
      folderId: documents.folderId,
      title: documents.title,
      plainText: documents.plainText,
      ...(includeHtml ? { htmlContent: documents.htmlContent } : {}),
      isFavorite: documents.isFavorite,
      isArchived: documents.isArchived,
      isRead: documents.isRead,
      allowExternalNetwork: documents.allowExternalNetwork,
      byteSize: documents.byteSize,
      deletedAt: documents.deletedAt,
      lastViewedAt: documents.lastViewedAt,
      createdAt: documents.createdAt,
      updatedAt: documents.updatedAt,
    })
    .from(documents)
    .where(and(...conditions))
    .orderBy(order === "asc" ? asc(orderByCol) : desc(orderByCol), desc(documents.updatedAt))
    .limit(filter === "recent" ? 30 : 500);

  const tagsMap = await getTagsMapForDocuments(rows.map((r) => r.id));

  const enriched = rows.map(({ plainText, ...row }) => {
    let cleaned = (plainText || "").trim();
    if (cleaned.toLowerCase().startsWith(row.title.toLowerCase())) {
      cleaned = cleaned.slice(row.title.length).replace(/^[\s•·\-—:|✓]+/, "").trim();
    }
    const excerpt = cleaned.length > 135 ? `${cleaned.slice(0, 135).trimEnd()}…` : cleaned;
    return {
      ...row,
      excerpt,
      tags: tagsMap.get(row.id) ?? [],
    };
  });

  return NextResponse.json({ documents: enriched });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json();
  const parsed = createDocSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid document payload." },
      { status: 400 }
    );
  }

  const ws = await resolveUserWorkspace(user.id, parsed.data.workspaceId);
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const htmlContent = parsed.data.htmlContent ?? DEFAULT_BLANK_HTML;
  const title =
    parsed.data.title && parsed.data.title.length > 0
      ? parsed.data.title
      : extractHtmlTitle(htmlContent, "Untitled Document");
  const plainText = extractPlainTextFromHtml(htmlContent);
  const byteSize = Buffer.byteLength(htmlContent, "utf8");
  const now = Date.now();
  const docId = nanoid();

  await db.insert(documents).values({
    id: docId,
    workspaceId: ws.id,
    folderId: parsed.data.folderId ?? null,
    title,
    htmlContent,
    plainText,
    isFavorite: parsed.data.isFavorite ?? false,
    isArchived: false,
    isRead: parsed.data.isRead ?? false,
    allowExternalNetwork:
      parsed.data.allowExternalNetwork ?? ws.defaultAllowExternalNetwork,
    byteSize,
    lastViewedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  // Resolve tag IDs (plus optional tagNames for n8n/REST convenience)
  const resolvedTagIds = new Set<string>(parsed.data.tagIds ?? []);
  if (parsed.data.tagNames && parsed.data.tagNames.length > 0) {
    for (const rawName of parsed.data.tagNames) {
      const normalized = rawName.toLowerCase();
      const existing = await db
        .select()
        .from(tags)
        .where(and(eq(tags.workspaceId, ws.id), eq(tags.name, normalized)))
        .get();
      if (existing) {
        resolvedTagIds.add(existing.id);
      } else {
        const newTagId = nanoid();
        await db.insert(tags).values({
          id: newTagId,
          workspaceId: ws.id,
          name: normalized,
          color: TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)],
          createdAt: now,
        });
        resolvedTagIds.add(newTagId);
      }
    }
  }

  if (resolvedTagIds.size > 0) {
    await db
      .insert(documentTags)
      .values([...resolvedTagIds].map((tagId) => ({ documentId: docId, tagId })))
      .onConflictDoNothing();
  }

  await db.insert(documentVersions).values({
    id: nanoid(),
    documentId: docId,
    title,
    htmlContent,
    byteSize,
    note: "Initial version",
    createdAt: now,
  });

  const tagsMap = await getTagsMapForDocuments([docId]);
  const docTagsList = tagsMap.get(docId) ?? [];

  if (
    !parsed.data.skipKarakeepSync &&
    htmlContent !== DEFAULT_BLANK_HTML &&
    plainText.trim().length > 0
  ) {
    void syncFolioDocToKarakeepPdf(user.id, {
      id: docId,
      title,
      htmlContent,
      isFavorite: parsed.data.isFavorite ?? false,
      tagNames: docTagsList.map((t) => t.name),
    });
  }

  return NextResponse.json(
    {
      document: {
        id: docId,
        workspaceId: ws.id,
        folderId: parsed.data.folderId ?? null,
        title,
        htmlContent,
        isFavorite: parsed.data.isFavorite ?? false,
        isArchived: false,
        isRead: parsed.data.isRead ?? false,
        allowExternalNetwork:
          parsed.data.allowExternalNetwork ?? ws.defaultAllowExternalNetwork,
        byteSize,
        deletedAt: null,
        lastViewedAt: now,
        createdAt: now,
        updatedAt: now,
        tags: tagsMap.get(docId) ?? [],
      },
    },
    { status: 201 }
  );
}
