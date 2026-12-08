import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/lib/auth";
import type { AiSettings } from "./config";

export type LimitResult =
  /** remaining: uses left today for this user; null = no per-user limit (admins). */
  | { ok: true; remaining: number | null; day: string }
  | { ok: false; reason: "user_limit" | "site_limit" };

/** Days are counted in UTC, so limits reset at midnight UTC. */
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Counts one AI request for this user, if both daily limits allow it.
 *
 * One INSERT ... ON CONFLICT DO UPDATE, so the per-user limit is exact even with
 * parallel requests (the user's row is locked while it is updated). The site-wide cap
 * is checked in the same statement; very close to the cap, requests running at the very
 * same moment can pass it by a few, which is fine for a quota guard.
 */
export async function checkAndCount(user: Pick<User, "id" | "role">, settings: AiSettings): Promise<LimitResult> {
  const userLimit = user.role === "admin" ? null : settings.perUserDailyLimit;
  if (userLimit !== null && userLimit <= 0) return { ok: false, reason: "user_limit" };
  if (settings.siteDailyLimit <= 0) return { ok: false, reason: "site_limit" };

  const db = await getDb();
  const day = today();
  const { rows } = await db.execute<{ count: number }>(sql`
    INSERT INTO ai_usage (user_id, day, count)
    SELECT ${user.id}::integer, ${day}::date, 1
    WHERE (SELECT coalesce(sum(count), 0) FROM ai_usage WHERE day = ${day}::date) < ${settings.siteDailyLimit}::integer
    ON CONFLICT (user_id, day) DO UPDATE SET count = ai_usage.count + 1
    ${userLimit === null ? sql`` : sql`WHERE ai_usage.count < ${userLimit}::integer`}
    RETURNING count
  `);

  if (rows[0]) {
    const used = Number(rows[0].count);
    return { ok: true, remaining: userLimit === null ? null : Math.max(0, userLimit - used), day };
  }

  // Nothing was counted: find out which limit was hit.
  if (userLimit !== null) {
    const [row] = await db
      .select({ count: schema.aiUsage.count })
      .from(schema.aiUsage)
      .where(and(eq(schema.aiUsage.userId, user.id), eq(schema.aiUsage.day, day)));
    if ((row?.count ?? 0) >= userLimit) return { ok: false, reason: "user_limit" };
  }
  return { ok: false, reason: "site_limit" };
}

/** Gives a use back when the AI request failed, so errors don't eat into the daily limit. */
export async function refundUse(userId: number, day: string): Promise<void> {
  const db = await getDb();
  await db
    .update(schema.aiUsage)
    .set({ count: sql`${schema.aiUsage.count} - 1` })
    .where(and(eq(schema.aiUsage.userId, userId), eq(schema.aiUsage.day, day), gt(schema.aiUsage.count, 0)));
}

/**
 * Counts one request made with the user's own key, if the admin's safety cap allows it.
 * Uses its own column (user_key_count), so it never touches the site's daily counter.
 */
export async function checkUserKeyCap(userId: number, cap: number): Promise<{ ok: true; day: string } | { ok: false }> {
  if (cap <= 0) return { ok: false };
  const db = await getDb();
  const day = today();
  const { rows } = await db.execute<{ user_key_count: number }>(sql`
    INSERT INTO ai_usage (user_id, day, count, user_key_count)
    VALUES (${userId}::integer, ${day}::date, 0, 1)
    ON CONFLICT (user_id, day) DO UPDATE SET user_key_count = ai_usage.user_key_count + 1
    WHERE ai_usage.user_key_count < ${cap}::integer
    RETURNING user_key_count
  `);
  return rows[0] ? { ok: true, day } : { ok: false };
}

/** Gives back a request with the user's own key that failed. */
export async function refundUserKeyUse(userId: number, day: string): Promise<void> {
  const db = await getDb();
  await db
    .update(schema.aiUsage)
    .set({ userKeyCount: sql`${schema.aiUsage.userKeyCount} - 1` })
    .where(and(eq(schema.aiUsage.userId, userId), eq(schema.aiUsage.day, day), gt(schema.aiUsage.userKeyCount, 0)));
}

/** Uses left today for this user, without counting one; null = no per-user limit (admins). */
export async function getRemainingUses(user: Pick<User, "id" | "role">, settings: AiSettings): Promise<number | null> {
  if (user.role === "admin") return null;
  const db = await getDb();
  const [row] = await db
    .select({ count: schema.aiUsage.count })
    .from(schema.aiUsage)
    .where(and(eq(schema.aiUsage.userId, user.id), eq(schema.aiUsage.day, today())));
  return Math.max(0, settings.perUserDailyLimit - (row?.count ?? 0));
}
