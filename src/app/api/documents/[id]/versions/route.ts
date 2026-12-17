import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import { documents, documentVersions, workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";

const createVersionSchema = z.object({
  note: z.string().trim().max(120).optional(),
});

async function getOwnedDoc(userId: string, docId: string) {
  const row = await db
    .select({ doc: documents })
    .from(documents)
    .innerJoin(workspaces, eq(documents.workspaceId, workspaces.id))
    .where(and(eq(documents.id, docId), eq(workspaces.userId, userId)))
    .get();
  return row?.doc ?? null;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const doc = await getOwnedDoc(user.id, id);
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const versions = await db
    .select()
    .from(documentVersions)
    .where(eq(documentVersions.documentId, id))
    .orderBy(desc(documentVersions.createdAt))
    .limit(50);

  return NextResponse.json({ versions });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const doc = await getOwnedDoc(user.id, id);
  if (!doc) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createVersionSchema.safeParse(body);

  const version = {
    id: nanoid(),
    documentId: id,
    title: doc.title,
    htmlContent: doc.htmlContent,
    byteSize: doc.byteSize,
    note: parsed.success && parsed.data.note ? parsed.data.note : "Manual snapshot",
    createdAt: Date.now(),
  };

  await db.insert(documentVersions).values(version);
  return NextResponse.json({ version }, { status: 201 });
}
