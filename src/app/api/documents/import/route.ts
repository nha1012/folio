import { NextResponse } from "next/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import { documents, documentVersions } from "@/db/schema";
import { requireAuth, resolveUserWorkspace } from "@/lib/api-helpers";
import { extractHtmlTitle, extractPlainTextFromHtml } from "@/lib/utils";

const jsonImportSchema = z.object({
  workspaceId: z.string().optional(),
  folderId: z.string().nullable().optional(),
  files: z
    .array(
      z.object({
        filename: z.string().optional(),
        title: z.string().optional(),
        htmlContent: z.string(),
      })
    )
    .min(1)
    .max(50),
});

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const contentType = req.headers.get("content-type") || "";
  let workspaceId: string | null = null;
  let folderId: string | null = null;
  const items: Array<{ filename?: string; title?: string; htmlContent: string }> = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    workspaceId = (form.get("workspaceId") as string | null) || null;
    folderId = (form.get("folderId") as string | null) || null;
    const files = form.getAll("files");
    for (const entry of files) {
      if (entry instanceof File) {
        const htmlContent = await entry.text();
        items.push({ filename: entry.name, htmlContent });
      }
    }
  } else {
    const body = await req.json();
    const parsed = jsonImportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid import payload." },
        { status: 400 }
      );
    }
    workspaceId = parsed.data.workspaceId ?? null;
    folderId = parsed.data.folderId ?? null;
    items.push(...parsed.data.files);
  }

  if (items.length === 0) {
    return NextResponse.json({ error: "No HTML files provided." }, { status: 400 });
  }

  const ws = await resolveUserWorkspace(user.id, workspaceId);
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const now = Date.now();
  const created = [];

  for (const item of items) {
    const fallbackTitle = item.filename
      ? item.filename.replace(/\.(html?|xhtml)$/i, "")
      : "Untitled Document";
    const title =
      item.title && item.title.trim().length > 0
        ? item.title.trim()
        : extractHtmlTitle(item.htmlContent, fallbackTitle);
    const plainText = extractPlainTextFromHtml(item.htmlContent);
    const byteSize = Buffer.byteLength(item.htmlContent, "utf8");
    const docId = nanoid();

    const record = {
      id: docId,
      workspaceId: ws.id,
      folderId,
      title,
      htmlContent: item.htmlContent,
      plainText,
      isFavorite: false,
      isArchived: false,
      allowExternalNetwork: ws.defaultAllowExternalNetwork,
      byteSize,
      deletedAt: null,
      lastViewedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    await db.insert(documents).values(record);
    await db.insert(documentVersions).values({
      id: nanoid(),
      documentId: docId,
      title,
      htmlContent: item.htmlContent,
      byteSize,
      note: item.filename ? `Imported from ${item.filename}` : "Imported HTML",
      createdAt: now,
    });

    created.push({
      id: docId,
      workspaceId: ws.id,
      folderId,
      title,
      isFavorite: false,
      isArchived: false,
      allowExternalNetwork: ws.defaultAllowExternalNetwork,
      byteSize,
      deletedAt: null,
      lastViewedAt: now,
      createdAt: now,
      updatedAt: now,
      tags: [],
    });
  }

  return NextResponse.json({ documents: created, count: created.length }, { status: 201 });
}
