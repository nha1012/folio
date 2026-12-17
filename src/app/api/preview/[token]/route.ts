import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { documents } from "@/db/schema";
import { verifyPreviewToken } from "@/lib/auth";
import { buildPreviewCsp } from "@/lib/preview-security";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const verified = verifyPreviewToken(token);
  if (!verified) {
    return new NextResponse("Invalid or expired preview token.", { status: 403 });
  }

  const doc = await db
    .select({
      htmlContent: documents.htmlContent,
      allowExternalNetwork: documents.allowExternalNetwork,
    })
    .from(documents)
    .where(eq(documents.id, verified.id))
    .get();

  if (!doc) {
    return new NextResponse("Document not found.", { status: 404 });
  }

  const csp = buildPreviewCsp(verified.net && doc.allowExternalNetwork);

  return new NextResponse(doc.htmlContent, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": csp,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
