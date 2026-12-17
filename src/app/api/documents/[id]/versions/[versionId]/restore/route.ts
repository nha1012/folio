import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/db";
import { documents, documentVersions, workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";
import { extractPlainTextFromHtml } from "@/lib/utils";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string; versionId: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id, versionId } = await context.params;

  const owned = await db
    .select({ doc: documents })
    .from(documents)
    .innerJoin(workspaces, eq(documents.workspaceId, workspaces.id))
    .where(and(eq(documents.id, id), eq(workspaces.userId, user.id)))
    .get();

  if (!owned) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const version = await db
    .select()
    .from(documentVersions)
    .where(
      and(eq(documentVersions.id, versionId), eq(documentVersions.documentId, id))
    )
    .get();

  if (!version) {
    return NextResponse.json({ error: "Version not found." }, { status: 404 });
  }

  const now = Date.now();
  const plainText = extractPlainTextFromHtml(version.htmlContent);
  const byteSize = Buffer.byteLength(version.htmlContent, "utf8");

  await db
    .update(documents)
    .set({
      title: version.title,
      htmlContent: version.htmlContent,
      plainText,
      byteSize,
      updatedAt: now,
    })
    .where(eq(documents.id, id));

  await db.insert(documentVersions).values({
    id: nanoid(),
    documentId: id,
    title: version.title,
    htmlContent: version.htmlContent,
    byteSize,
    note: `Restored from snapshot (${new Date(version.createdAt).toLocaleString()})`,
    createdAt: now,
  });

  return NextResponse.json({
    ok: true,
    document: {
      ...owned.doc,
      title: version.title,
      htmlContent: version.htmlContent,
      byteSize,
      updatedAt: now,
    },
  });
}
