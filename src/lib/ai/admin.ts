import "server-only";
import { and, count, desc, eq, gte, ilike, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import type { AiSettings } from "./config";

/** Queries for the admin AI pages. Lists are filtered and paginated in SQL. */

export const LOGS_PER_PAGE = 25;

export const LOG_KINDS = ["polish", "reply", "template", "example"] as const;
export const LOG_STATUSES = ["new", "approved", "rejected"] as const;
export const LOG_RATINGS = ["up", "down", "none"] as const;
export const LOG_LABELS = ["safe", "risky"] as const;

/** Filters from the URL query string. Unknown or invalid values are ignored. */
export const logFiltersSchema = z.object({
  kind: z.enum(LOG_KINDS).optional().catch(undefined),
  status: z.enum(LOG_STATUSES).optional().catch(undefined),
  rating: z.enum(LOG_RATINGS).optional().catch(undefined),
  label: z.enum(LOG_LABELS).optional().catch(undefined),
  q: z
    .string()
    .trim()
    .max(200)
    .optional()
    .catch(undefined)
    .transform((s) => s || undefined),
  page: z.coerce.number().int().min(1).max(100_000).catch(1).default(1),
});
export type LogFilters = z.output<typeof logFiltersSchema>;

/** Reads the filters from Next's searchParams (a value given twice uses the first). */
export function parseLogFilters(params: Record<string, string | string[] | undefined>): LogFilters {
  const flat = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
  return logFiltersSchema.parse(flat);
}

const l = schema.aiLogs;

/** Escapes % and _ so a search is matched literally. */
const likeText = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

function whereFor(f: Omit<LogFilters, "page">): SQL | undefined {
  const conds: (SQL | undefined)[] = [];
  if (f.kind) conds.push(eq(l.kind, f.kind));
  if (f.status) conds.push(eq(l.status, f.status));
  if (f.label) conds.push(eq(l.label, f.label));
  if (f.rating === "up") conds.push(eq(l.rating, 1));
  if (f.rating === "down") conds.push(eq(l.rating, -1));
  if (f.rating === "none") conds.push(isNull(l.rating));
  if (f.q) {
    const p = likeText(f.q);
    conds.push(or(ilike(l.input, p), ilike(l.output, p), ilike(l.corrected, p), ilike(schema.users.email, p)));
  }
  return conds.length ? and(...conds) : undefined;
}

export interface LogRow {
  id: number;
  createdAt: Date;
  email: string | null;
  kind: (typeof LOG_KINDS)[number];
  input: string;
  output: string;
  corrected: string | null;
  rating: number | null;
  status: (typeof LOG_STATUSES)[number];
  passedCheck: boolean;
  label: "safe" | "risky" | null;
  context: Record<string, unknown>;
}

const PREVIEW = 160;

/** One page of log entries, newest first, with short previews of the texts. */
export async function listLogs(f: LogFilters): Promise<{ rows: LogRow[]; total: number; pages: number }> {
  const db = await getDb();
  const where = whereFor(f);
  const [rows, [{ n }]] = await Promise.all([
    db
      .select({
        id: l.id,
        createdAt: l.createdAt,
        email: schema.users.email,
        kind: l.kind,
        input: sql<string>`left(${l.input}, ${PREVIEW})`,
        output: sql<string>`left(${l.output}, ${PREVIEW})`,
        corrected: sql<string | null>`left(${l.corrected}, ${PREVIEW})`,
        rating: l.rating,
        status: l.status,
        passedCheck: l.passedCheck,
        label: l.label,
        context: l.context,
      })
      .from(l)
      .leftJoin(schema.users, eq(schema.users.id, l.userId))
      .where(where)
      .orderBy(desc(l.createdAt), desc(l.id))
      .limit(LOGS_PER_PAGE)
      .offset((f.page - 1) * LOGS_PER_PAGE),
    db.select({ n: count() }).from(l).leftJoin(schema.users, eq(schema.users.id, l.userId)).where(where),
  ]);
  return { rows: rows as LogRow[], total: n, pages: Math.max(1, Math.ceil(n / LOGS_PER_PAGE)) };
}

export async function getLog(id: number): Promise<LogRow | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const db = await getDb();
  const [row] = await db
    .select({
      id: l.id,
      createdAt: l.createdAt,
      email: schema.users.email,
      kind: l.kind,
      input: l.input,
      output: l.output,
      corrected: l.corrected,
      rating: l.rating,
      status: l.status,
      passedCheck: l.passedCheck,
      label: l.label,
      context: l.context,
    })
    .from(l)
    .leftJoin(schema.users, eq(schema.users.id, l.userId))
    .where(eq(l.id, id));
  return (row as LogRow | undefined) ?? null;
}

/* ------------------------------------------------------------------ */
/* Numbers                                                             */
/* ------------------------------------------------------------------ */

const today = () => new Date().toISOString().slice(0, 10);

/** AI requests counted today (UTC) for the whole site. */
export async function getSiteUsageToday(): Promise<number> {
  const db = await getDb();
  const [r] = await db
    .select({ n: sql<number>`coalesce(sum(${schema.aiUsage.count}), 0)` })
    .from(schema.aiUsage)
    .where(eq(schema.aiUsage.day, today()));
  return Number(r?.n ?? 0);
}

export interface AiStats {
  requestsToday: number;
  /** 👍 share of rated answers in the last 30 days, 0–100; null when nothing was rated. */
  thumbsUpRate: number | null;
  rated: number;
  /** AI answers still waiting for review (status "new"). */
  waiting: number;
}

export async function getAiStats(): Promise<AiStats> {
  const db = await getDb();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [requestsToday, [r], [w]] = await Promise.all([
    getSiteUsageToday(),
    db
      .select({
        up: sql<number>`count(*) filter (where ${l.rating} = 1)`,
        rated: sql<number>`count(*) filter (where ${l.rating} is not null)`,
      })
      .from(l)
      .where(gte(l.createdAt, since)),
    db
      .select({ n: count() })
      .from(l)
      .where(and(eq(l.status, "new"), ne(l.kind, "example"))),
  ]);
  const rated = Number(r?.rated ?? 0);
  return {
    requestsToday,
    rated,
    thumbsUpRate: rated ? Math.round((Number(r.up) / rated) * 100) : null,
    waiting: w?.n ?? 0,
  };
}

/* ------------------------------------------------------------------ */
/* Privacy cleanup                                                     */
/* ------------------------------------------------------------------ */

/**
 * Deletes log entries still waiting for review ("new") that are older than
 * logRetentionDays. Approved and rejected entries are kept. Runs at most once a day:
 * the first call of the day claims the day in the settings table, so parallel calls
 * don't both run it. Returns the number of entries deleted.
 */
export async function cleanupOldLogs(settings: AiSettings): Promise<number> {
  const db = await getDb();
  const day = today();
  const value = { day };
  const claimed = await db
    .insert(schema.settings)
    .values({ key: "aiCleanup", value })
    .onConflictDoUpdate({
      target: schema.settings.key,
      set: { value },
      setWhere: sql`${schema.settings.value}->>'day' is distinct from ${day}`,
    })
    .returning({ key: schema.settings.key });
  if (!claimed.length) return 0;

  const cutoff = new Date(Date.now() - settings.logRetentionDays * 24 * 60 * 60 * 1000);
  const deleted = await db
    .delete(l)
    .where(and(eq(l.status, "new"), ne(l.kind, "example"), lt(l.createdAt, cutoff)))
    .returning({ id: l.id });
  if (deleted.length) console.log(`AI log cleanup: deleted ${deleted.length} unreviewed entries older than ${settings.logRetentionDays} days.`);
  return deleted.length;
}
