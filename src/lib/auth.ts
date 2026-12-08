import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb, schema } from "@/db";
import type { Role } from "@/db/schema";
import { SESSION_COOKIE, SESSION_DAYS, SIGNED_IN_HINT_COOKIE, signSession, verifySession } from "./session-token";

export interface User {
  id: number;
  email: string;
  name: string;
  avatarUrl: string;
  role: Role;
}

const userColumns = {
  id: schema.users.id,
  email: schema.users.email,
  name: schema.users.name,
  avatarUrl: schema.users.avatarUrl,
  role: schema.users.role,
};

/** Options for the "fmg_signed_in" UI hint cookie (not httpOnly on purpose; never used for security). */
export const SIGNED_IN_HINT_OPTIONS = {
  httpOnly: false,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: SESSION_DAYS * 24 * 60 * 60,
} as const;

export async function createSession(user: Pick<User, "id" | "email">) {
  const token = await signSession({ sub: String(user.id), email: user.email });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  jar.set(SIGNED_IN_HINT_COOKIE, "1", SIGNED_IN_HINT_OPTIONS);
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(SIGNED_IN_HINT_COOKIE);
}

/** The signed-in user, or null. Reads the role fresh from the database. */
export async function getCurrentUser(): Promise<User | null> {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDb();
  const [user] = await db.select(userColumns).from(schema.users).where(eq(schema.users.id, Number(session.sub)));
  return user ?? null;
}

/** Use on pages and actions that need any signed-in user. */
export async function requireUser(next = "/account"): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Use at the top of every admin page and server action. */
export async function requireAdmin(): Promise<User> {
  const user = await requireUser("/admin");
  if (user.role !== "admin") redirect("/account?denied=1");
  return user;
}

/**
 * Signs in a Google user. Creates the account on first sign-in: the very first
 * account becomes "admin", everyone after that is a normal "user".
 */
export async function upsertGoogleUser(email: string, name: string, avatarUrl: string): Promise<User> {
  const db = await getDb();
  const [user] = await db
    .insert(schema.users)
    .values({
      email,
      name,
      avatarUrl,
      // Decided inside the INSERT so two simultaneous first sign-ins can't both read "no users yet" early.
      role: sql`case when exists (select 1 from ${schema.users}) then 'user' else 'admin' end`,
      lastLoginAt: new Date(),
    })
    .onConflictDoUpdate({
      target: schema.users.email,
      set: {
        lastLoginAt: new Date(),
        avatarUrl: avatarUrl || sql`${schema.users.avatarUrl}`,
        name: sql`case when ${schema.users.name} = '' then ${name} else ${schema.users.name} end`,
      },
    })
    .returning(userColumns);
  return user;
}

export const hashPassword = (password: string) => bcrypt.hash(password, 12);

/** False for users who only sign in with Google. */
export async function hasPassword(userId: number): Promise<boolean> {
  const db = await getDb();
  const [row] = await db.select({ h: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, userId));
  return !!row?.h;
}

export async function verifyCredentials(email: string, password: string): Promise<User | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.users).where(eq(schema.users.email, email.trim().toLowerCase()));
  // Compare against a dummy hash when there is no password, so timing doesn't reveal valid emails.
  const ok = await bcrypt.compare(password, row?.passwordHash ?? "$2a$12$uSOe6jLGWo9n9VlxqLdc4ub.2nC5RjlB63jWMdIcncuOfMqyRKLvu");
  if (!row?.passwordHash || !ok) return null;
  return { id: row.id, email: row.email, name: row.name, avatarUrl: row.avatarUrl, role: row.role };
}

/* ---------- simple in-memory login throttling (per IP) ---------- */

const attempts = new Map<string, { fails: number; until: number }>();
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export function isLocked(ip: string): boolean {
  const a = attempts.get(ip);
  return !!a && a.fails >= MAX_FAILS && a.until > Date.now();
}

export function recordFailure(ip: string) {
  const a = attempts.get(ip);
  const fails = a && a.until > Date.now() ? a.fails + 1 : 1;
  attempts.set(ip, { fails, until: Date.now() + LOCK_MS });
}

export function clearFailures(ip: string) {
  attempts.delete(ip);
}

/** Only allow redirects to paths on this site. */
export function safeNext(next: string | null | undefined, fallback = "/account"): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}
