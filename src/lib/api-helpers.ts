import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { workspaces, tags, documentTags } from "@/db/schema";
import { getAuthUser, type AuthUser } from "@/lib/auth";
import type { TagDTO } from "@/lib/types";

export async function requireAuth(): Promise<
  { user: AuthUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getAuthUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { user, error: null };
}

export async function resolveUserWorkspace(
  userId: string,
  requestedWorkspaceId?: string | null
) {
  if (requestedWorkspaceId) {
    const ws = await db
      .select()
      .from(workspaces)
      .where(
        and(eq(workspaces.id, requestedWorkspaceId), eq(workspaces.userId, userId))
      )
      .get();
    if (ws) return ws;
    return null;
  }

  return (
    (await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.userId, userId))
      .get()) ?? null
  );
}

export async function getTagsMapForDocuments(
  documentIds: string[]
): Promise<Map<string, TagDTO[]>> {
  const map = new Map<string, TagDTO[]>();
  if (documentIds.length === 0) return map;

  const rows = await db
    .select({
      documentId: documentTags.documentId,
      id: tags.id,
      workspaceId: tags.workspaceId,
      name: tags.name,
      color: tags.color,
    })
    .from(documentTags)
    .innerJoin(tags, eq(documentTags.tagId, tags.id))
    .where(inArray(documentTags.documentId, documentIds));

  for (const row of rows) {
    const list = map.get(row.documentId) ?? [];
    list.push({
      id: row.id,
      workspaceId: row.workspaceId,
      name: row.name,
      color: row.color,
    });
    map.set(row.documentId, list);
  }
  return map;
}
