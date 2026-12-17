import { NextResponse } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { workspaces } from "@/db/schema";
import { requireAuth } from "@/lib/api-helpers";

const patchWorkspaceSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  icon: z.string().trim().min(1).max(4).optional(),
  defaultAllowExternalNetwork: z.boolean().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const existing = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.id, id), eq(workspaces.userId, user.id)))
    .get();
  if (!existing) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  const body = await req.json();
  const parsed = patchWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const updated = {
    name: parsed.data.name ?? existing.name,
    icon: parsed.data.icon ?? existing.icon,
    defaultAllowExternalNetwork:
      parsed.data.defaultAllowExternalNetwork ??
      existing.defaultAllowExternalNetwork,
    updatedAt: Date.now(),
  };

  await db.update(workspaces).set(updated).where(eq(workspaces.id, id));
  return NextResponse.json({ workspace: { ...existing, ...updated } });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user, error } = await requireAuth();
  if (error) return error;
  const { id } = await context.params;

  const [{ total }] = await db
    .select({ total: count() })
    .from(workspaces)
    .where(eq(workspaces.userId, user.id));

  if (total <= 1) {
    return NextResponse.json(
      { error: "Cannot delete your only workspace." },
      { status: 400 }
    );
  }

  const result = await db
    .delete(workspaces)
    .where(and(eq(workspaces.id, id), eq(workspaces.userId, user.id)));

  if (result.changes === 0) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
