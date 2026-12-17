import { NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  createSession,
  hashPassword,
  seedInitialWorkspaceForUser,
  setSessionCookie,
} from "@/lib/auth";

const registerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().email().trim().toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export async function POST(req: Request) {
  try {
    const [{ total }] = await db.select({ total: count() }).from(users);
    if (total > 0 && process.env.FOLIO_ALLOW_REGISTRATION !== "true") {
      return NextResponse.json(
        { error: "Registration is disabled on this Folio instance." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, parsed.data.email))
      .get();

    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const userId = nanoid();
    const now = Date.now();
    await db.insert(users).values({
      id: userId,
      email: parsed.data.email,
      name: parsed.data.name,
      passwordHash: hashPassword(parsed.data.password),
      createdAt: now,
    });

    await seedInitialWorkspaceForUser(userId);

    const session = await createSession(userId);
    await setSessionCookie(session.token, session.expiresAt);

    return NextResponse.json(
      {
        user: {
          id: userId,
          email: parsed.data.email,
          name: parsed.data.name,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
