import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-helpers";
import { getKarakeepConfig, karakeepFetch } from "@/lib/karakeep";

const patchSchema = z.object({
  archived: z.boolean().optional(),
  favourited: z.boolean().optional(),
  title: z.string().max(240).nullable().optional(),
  note: z.string().nullable().optional(),
  summary: z.string().nullable().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const config = await getKarakeepConfig(user.id);
  if (!config.apiKey) {
    return NextResponse.json(
      { error: "Karakeep API key is not configured." },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  try {
    const res = await karakeepFetch(
      config,
      `/bookmarks/${encodeURIComponent(id)}?includeContent=true`
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return NextResponse.json(
        { error: data?.error || `Karakeep returned ${res.status}` },
        { status: res.status }
      );
    }
    return NextResponse.json({ bookmark: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch bookmark." },
      { status: 502 }
    );
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const config = await getKarakeepConfig(user.id);
  if (!config.apiKey) {
    return NextResponse.json(
      { error: "Karakeep API key is not configured." },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }

  const { id } = await context.params;
  try {
    const res = await karakeepFetch(
      config,
      `/bookmarks/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify(parsed.data),
      }
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return NextResponse.json(
        { error: data?.error || `Karakeep returned ${res.status}` },
        { status: res.status }
      );
    }
    return NextResponse.json({ bookmark: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update bookmark." },
      { status: 502 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const config = await getKarakeepConfig(user.id);
  if (!config.apiKey) {
    return NextResponse.json(
      { error: "Karakeep API key is not configured." },
      { status: 400 }
    );
  }

  const { id } = await context.params;
  try {
    const res = await karakeepFetch(
      config,
      `/bookmarks/${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return NextResponse.json(
        { error: text || `Karakeep returned ${res.status}` },
        { status: res.status }
      );
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete bookmark." },
      { status: 502 }
    );
  }
}
