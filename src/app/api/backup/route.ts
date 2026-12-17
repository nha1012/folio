import { NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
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

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const userWorkspaces = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.userId, user.id));

  const wsIds = userWorkspaces.map((w) => w.id);
  if (wsIds.length === 0) {
    return NextResponse.json({
      version: 1,
      exportedAt: Date.now(),
      workspaces: [],
      folders: [],
      tags: [],
      documents: [],
      documentTags: [],
      documentVersions: [],
    });
  }

  const allFolders = await db
    .select()
    .from(folders)
    .where(inArray(folders.workspaceId, wsIds));
  const allTags = await db
    .select()
    .from(tags)
    .where(inArray(tags.workspaceId, wsIds));
  const allDocs = await db
    .select()
    .from(documents)
    .where(inArray(documents.workspaceId, wsIds));

  const docIds = allDocs.map((d) => d.id);
  const allDocTags =
    docIds.length > 0
      ? await db
          .select()
          .from(documentTags)
          .where(inArray(documentTags.documentId, docIds))
      : [];
  const allVersions =
    docIds.length > 0
      ? await db
          .select()
          .from(documentVersions)
          .where(inArray(documentVersions.documentId, docIds))
      : [];

  const payload = {
    version: 1,
    exportedAt: Date.now(),
    workspaces: userWorkspaces,
    folders: allFolders,
    tags: allTags,
    documents: allDocs,
    documentTags: allDocTags,
    documentVersions: allVersions,
  };

  const dateStr = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="folio-backup-${dateStr}.json"`,
    },
  });
}
