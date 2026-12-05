import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { getDb, schema } from "@/db";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "./session-token";

export interface Admin {
  id: number;
  email: string;
  name: string;
}

export async function createSession(admin: Admin) {
  const token = await signSession({ sub: String(admin.id), email: admin.email });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The signed-in admin, or null. Also confirms the account still exists. */
export async function getCurrentAdmin(): Promise<Admin | null> {
  const session = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const db = await getDb();
  const [admin] = await db
    .select({ id: schema.admins.id, email: schema.admins.email, name: schema.admins.name })
    .from(schema.admins)
    .where(eq(schema.admins.id, Number(session.sub)));
  return admin ?? null;
}

/** Use at the top of every admin page and server action. */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

export async function adminCount(): Promise<number> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.admins);
  return n;
}

export const hashPassword = (password: string) => bcrypt.hash(password, 12);

export async function verifyCredentials(email: string, password: string): Promise<Admin | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.admins).where(eq(schema.admins.email, email.trim().toLowerCase()));
  // Compare against a dummy hash when the user doesn't exist, so timing doesn't reveal valid emails.
  const ok = await bcrypt.compare(password, row?.passwordHash ?? "$2a$12$uSOe6jLGWo9n9VlxqLdc4ub.2nC5RjlB63jWMdIcncuOfMqyRKLvu");
  return row && ok ? { id: row.id, email: row.email, name: row.name } : null;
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
