import { NextResponse } from "next/server";
import { count } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getAuthUser } from "@/lib/auth";

export async function GET() {
  const user = await getAuthUser();
  const [{ total }] = await db.select({ total: count() }).from(users);
  const allowRegistration =
    total === 0 || process.env.FOLIO_ALLOW_REGISTRATION === "true";

  return NextResponse.json({
    user: user ? { id: user.id, email: user.email, name: user.name } : null,
    needsSetup: total === 0,
    allowRegistration,
    previewOrigin: process.env.NEXT_PUBLIC_PREVIEW_ORIGIN || null,
  });
}
