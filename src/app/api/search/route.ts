import { NextResponse } from "next/server";
import { sqlite } from "@/db";
import {
  getTagsMapForDocuments,
  requireAuth,
  resolveUserWorkspace,
} from "@/lib/api-helpers";

function buildFtsQuery(raw: string): string {
  const tokens = raw
    .trim()
    .split(/\s+/)
    .map((t) => t.replace(/["'*():^~-]/g, ""))
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return "";
  return tokens.map((t) => `"${t}"*`).join(" AND ");
}

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const ws = await resolveUserWorkspace(user.id, searchParams.get("workspaceId"));
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  if (!q) {
    return NextResponse.json({ results: [] });
  }

  const ftsQuery = buildFtsQuery(q);
  if (!ftsQuery) {
    return NextResponse.json({ results: [] });
  }

  try {
    const stmt = sqlite.prepare(`
      SELECT
        d.id,
        d.workspace_id AS workspaceId,
        d.folder_id AS folderId,
        d.title,
        d.is_favorite AS isFavorite,
        d.is_archived AS isArchived,
        d.allow_external_network AS allowExternalNetwork,
        d.byte_size AS byteSize,
        d.deleted_at AS deletedAt,
        d.last_viewed_at AS lastViewedAt,
        d.created_at AS createdAt,
        d.updated_at AS updatedAt,
        snippet(documents_fts, 3, '', '', '...', 18) AS snippet
      FROM documents_fts
      INNER JOIN documents d ON d.id = documents_fts.document_id
      WHERE documents_fts MATCH ?
        AND d.workspace_id = ?
        AND d.deleted_at IS NULL
      ORDER BY bm25(documents_fts, 10.0, 1.0)
      LIMIT 30
    `);

    const rows = stmt.all(ftsQuery, ws.id) as Array<{
      id: string;
      workspaceId: string;
      folderId: string | null;
      title: string;
      isFavorite: number;
      isArchived: number;
      allowExternalNetwork: number;
      byteSize: number;
      deletedAt: number | null;
      lastViewedAt: number | null;
      createdAt: number;
      updatedAt: number;
      snippet: string;
    }>;

    const tagsMap = await getTagsMapForDocuments(rows.map((r) => r.id));

    const results = rows.map((r) => ({
      ...r,
      isFavorite: Boolean(r.isFavorite),
      isArchived: Boolean(r.isArchived),
      allowExternalNetwork: Boolean(r.allowExternalNetwork),
      tags: tagsMap.get(r.id) ?? [],
    }));

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json({ results: [] });
  }
}
