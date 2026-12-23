import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/api-helpers";
import { getKarakeepConfig, karakeepFetch } from "@/lib/karakeep";

export async function GET(
  _req: Request,
  context: { params: Promise<{ assetId: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const config = await getKarakeepConfig(user.id);
  if (!config.apiKey) {
    return NextResponse.json({ error: "Not configured" }, { status: 400 });
  }

  const { assetId } = await context.params;
  try {
    const res = await karakeepFetch(
      config,
      `/assets/${encodeURIComponent(assetId)}`
    );
    if (!res.ok) {
      return new NextResponse(null, { status: res.status });
    }
    const contentType =
      res.headers.get("content-type") || "application/octet-stream";
    const buf = await res.arrayBuffer();
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
