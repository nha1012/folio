import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/api-helpers";
import { getKarakeepConfig, karakeepFetch } from "@/lib/karakeep";

const createBookmarkSchema = z.object({
  type: z.enum(["link", "text"]).default("link"),
  url: z.string().trim().url().optional(),
  text: z.string().trim().min(1).optional(),
  title: z.string().trim().max(240).optional(),
  note: z.string().trim().optional(),
});

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const config = await getKarakeepConfig(user.id);
  if (!config.apiKey) {
    return NextResponse.json({
      configured: false,
      baseUrl: config.baseUrl,
      bookmarks: [],
      nextCursor: null,
      tags: [],
      lists: [],
    });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const tagId = searchParams.get("tagId")?.trim() || "";
  const listId = searchParams.get("listId")?.trim() || "";
  const favourited = searchParams.get("favourited");
  const archived = searchParams.get("archived");
  const cursor = searchParams.get("cursor")?.trim() || "";
  const limit = searchParams.get("limit") || "30";
  const includeMeta = searchParams.get("includeMeta") === "true";

  const params = new URLSearchParams();
  params.set("limit", limit);
  if (cursor) params.set("cursor", cursor);

  let endpoint = "/bookmarks";
  if (q) {
    endpoint = "/bookmarks/search";
    params.set("q", q);
  } else if (tagId) {
    endpoint = `/tags/${encodeURIComponent(tagId)}/bookmarks`;
  } else if (listId) {
    endpoint = `/lists/${encodeURIComponent(listId)}/bookmarks`;
  } else {
    if (favourited === "true") params.set("favourited", "true");
    if (archived === "true") params.set("archived", "true");
    else if (archived === "false") params.set("archived", "false");
  }

  try {
    const requests: Promise<Response>[] = [
      karakeepFetch(config, `${endpoint}?${params.toString()}`),
    ];
    if (includeMeta) {
      requests.push(karakeepFetch(config, "/tags"));
      requests.push(karakeepFetch(config, "/lists"));
    }

    const [bmRes, tagsRes, listsRes] = await Promise.all(requests);

    if (!bmRes.ok) {
      const text = await bmRes.text().catch(() => "");
      return NextResponse.json(
        {
          configured: true,
          error: `Karakeep API error (${bmRes.status}): ${text.slice(0, 160)}`,
        },
        { status: 502 }
      );
    }

    const bmData = await bmRes.json();
    const tagsData =
      tagsRes && tagsRes.ok ? await tagsRes.json().catch(() => null) : null;
    const listsData =
      listsRes && listsRes.ok ? await listsRes.json().catch(() => null) : null;

    return NextResponse.json({
      configured: true,
      baseUrl: config.baseUrl,
      bookmarks: bmData.bookmarks || [],
      nextCursor: bmData.nextCursor ?? null,
      tags: tagsData?.tags ?? undefined,
      lists: listsData?.lists ?? undefined,
    });
  } catch (err) {
    return NextResponse.json(
      {
        configured: true,
        error:
          err instanceof Error ? err.message : "Failed to connect to Karakeep.",
      },
      { status: 502 }
    );
  }
}

export async function POST(req: Request) {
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
  const parsed = createBookmarkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid bookmark payload." },
      { status: 400 }
    );
  }

  const payload =
    parsed.data.type === "link"
      ? {
          type: "link",
          url: parsed.data.url,
          title: parsed.data.title || undefined,
          note: parsed.data.note || undefined,
        }
      : {
          type: "text",
          text: parsed.data.text,
          title: parsed.data.title || undefined,
          note: parsed.data.note || undefined,
        };

  if (parsed.data.type === "link" && !parsed.data.url) {
    return NextResponse.json({ error: "URL is required." }, { status: 400 });
  }
  if (parsed.data.type === "text" && !parsed.data.text) {
    return NextResponse.json({ error: "Text is required." }, { status: 400 });
  }

  try {
    const res = await karakeepFetch(config, "/bookmarks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return NextResponse.json(
        { error: data?.error || `Karakeep returned ${res.status}` },
        { status: res.status }
      );
    }
    return NextResponse.json({ bookmark: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create bookmark.",
      },
      { status: 502 }
    );
  }
}
