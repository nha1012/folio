import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import { folders } from "@/db/schema";
import { requireAuth, resolveUserWorkspace } from "@/lib/api-helpers";

const createFolderSchema = z.object({
  workspaceId: z.string().optional(),
  parentId: z.string().nullable().optional(),
  name: z.string().trim().min(1).max(80),
});

export async function GET(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const ws = await resolveUserWorkspace(user.id, searchParams.get("workspaceId"));
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const list = await db
    .select()
    .from(folders)
    .where(eq(folders.workspaceId, ws.id))
    .orderBy(asc(folders.sortOrder), asc(folders.name));

  return NextResponse.json({ folders: list });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json();
  const parsed = createFolderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid folder payload." }, { status: 400 });
  }

  const ws = await resolveUserWorkspace(user.id, parsed.data.workspaceId);
  if (!ws) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const now = Date.now();
  const folder = {
    id: nanoid(),
    workspaceId: ws.id,
    parentId: parsed.data.parentId ?? null,
    name: parsed.data.name,
    sortOrder: 0,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(folders).values(folder);
  return NextResponse.json({ folder }, { status: 201 });
}
