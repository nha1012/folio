import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { documents, workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";
import { slugifyFilename } from "@/lib/utils";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const row = await db
    .select({ doc: documents })
    .from(documents)
    .innerJoin(workspaces, eq(documents.workspaceId, workspaces.id))
    .where(and(eq(documents.id, id), eq(workspaces.userId, user.id)))
    .get();

  if (!row) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  const filename = slugifyFilename(row.doc.title);

  return new NextResponse(row.doc.htmlContent, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
