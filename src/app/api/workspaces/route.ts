import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import { workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";

const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(60),
  icon: z.string().trim().min(1).max(4).optional(),
  defaultAllowExternalNetwork: z.boolean().optional(),
});

export async function GET() {
  const { user, error } = await requireAuth();
  if (error) return error;

  const list = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.userId, user.id))
    .orderBy(asc(workspaces.createdAt));

  return NextResponse.json({ workspaces: list });
}

export async function POST(req: Request) {
  const { user, error } = await requireAuth();
  if (error) return error;

  const body = await req.json();
  const parsed = createWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid workspace name." }, { status: 400 });
  }

  const now = Date.now();
  const ws = {
    id: nanoid(),
    userId: user.id,
    name: parsed.data.name,
    icon: parsed.data.icon || parsed.data.name.charAt(0).toUpperCase(),
    defaultAllowExternalNetwork: parsed.data.defaultAllowExternalNetwork ?? false,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(workspaces).values(ws);
  return NextResponse.json({ workspace: ws }, { status: 201 });
}
