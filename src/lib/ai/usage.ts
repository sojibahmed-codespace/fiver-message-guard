import "server-only";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { KeySource } from "@/db/schema";
import type { AiUsage } from "./provider";

/**
 * Token and request tracking for the admin "AI usage" page.
 *
 * Every successful AI entry in ai_logs stores the tokens, time and number of provider calls
 * behind it (a retry is an extra call); failed calls are stored in ai_errors. Days follow
 * Google's quota day, which resets at midnight Pacific time.
 */

export const QUOTA_TIME_ZONE = "America/Los_Angeles";

/* ------------------------------------------------------------------ */
/* Writing                                                             */
/* ------------------------------------------------------------------ */

export interface CallUsage extends AiUsage {
  /** Provider calls made (1, or 2 with a retry). */
  apiCalls: number;
  durationMs: number;
  model: string | null;
}

export const emptyUsage = (): CallUsage => ({
  inputTokens: null,
  outputTokens: null,
  thinkingTokens: null,
  totalTokens: null,
  apiCalls: 0,
  durationMs: 0,
  model: null,
});

const add = (a: number | null, b: number | null) => (a === null && b === null ? null : (a ?? 0) + (b ?? 0));

/** Adds one provider call to a running total. */
export function addCall(total: CallUsage, call: { usage: AiUsage; durationMs: number; model: string }): CallUsage {
  return {
    inputTokens: add(total.inputTokens, call.usage.inputTokens),
    outputTokens: add(total.outputTokens, call.usage.outputTokens),
    thinkingTokens: add(total.thinkingTokens, call.usage.thinkingTokens),
    totalTokens: add(total.totalTokens, call.usage.totalTokens),
    apiCalls: total.apiCalls + 1,
    durationMs: total.durationMs + call.durationMs,
    model: call.model,
  };
}

/** The ai_logs columns for a usage total. */
export function usageColumns(u: CallUsage) {
  return {
    inputTokens: u.inputTokens,
    outputTokens: u.outputTokens,
    thinkingTokens: u.thinkingTokens,
    totalTokens: u.totalTokens,
    durationMs: u.durationMs,
    model: u.model,
    apiCalls: u.apiCalls,
  };
}

/** Saves a failed provider call. Never throws: tracking must not break the AI request. */
export async function recordAiFailure(f: {
  kind: string;
  code: string;
  httpStatus: number | null;
  model: string;
  durationMs: number;
  message: string;
  keySource: KeySource;
}): Promise<void> {
  if (f.code === "quota") console.warn(`AI ${f.kind}: the provider's rate limit was reached (HTTP 429).`);
  try {
    const db = await getDb();
    await db.insert(schema.aiErrors).values({ ...f, kind: f.kind.slice(0, 40), message: f.message.slice(0, 300) });
  } catch (err) {
    console.error("Could not save the AI failure:", err instanceof Error ? err.message : err);
  }
}

/* ------------------------------------------------------------------ */
/* Reading (admin page)                                                */
/* ------------------------------------------------------------------ */

export const USAGE_KINDS = ["polish", "reply", "template"] as const;
export type UsageKind = (typeof USAGE_KINDS)[number];

export interface UsageDay {
  /** YYYY-MM-DD, Pacific time. */
  day: string;
  requests: number;
  tokens: number;
  rateLimited: number;
}

export interface RecentRequest {
  id: number;
  createdAt: Date;
  kind: string;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  thinkingTokens: number | null;
  totalTokens: number | null;
  durationMs: number | null;
  apiCalls: number | null;
  email: string | null;
}

export interface UsageDashboard {
  /** When Google's current quota day started and when it resets (next midnight Pacific). */
  dayStart: Date;
  resetsAt: Date;
  /** Provider calls since midnight Pacific (retries and failed calls count; rate-limited ones don't). */
  requestsToday: number;
  /** In the last 60 seconds. */
  requestsLastMinute: number;
  tokensLastMinute: number;
  tokensToday: { input: number; output: number; thinking: number; total: number };
  /** Average tokens per provider call over the last 14 days, by kind (null = no calls). */
  averages: Record<UsageKind, { calls: number; input: number; output: number; total: number } | null>;
  thinking14d: number;
  rateLimitedToday: number;
  rateLimited14d: number;
  lastFailure: { at: Date; code: string; message: string } | null;
  days: UsageDay[];
  recent: RecentRequest[];
}

const n = (v: unknown) => Number(v ?? 0) || 0;
const toDate = (v: unknown) => (v instanceof Date ? v : new Date(String(v)));

export async function getUsageDashboard(): Promise<UsageDashboard> {
  const db = await getDb();
  const tz = QUOTA_TIME_ZONE;
  // Start of today in Pacific time, as a timestamptz.
  const dayStart = sql`(date_trunc('day', now() AT TIME ZONE ${tz}) AT TIME ZONE ${tz})`;
  const calls = sql`coalesce(api_calls, 1)`;
  // Users' own keys have their own quota: only the site's key counts here.
  const SITE = sql`coalesce(key_source, 'site') = 'site'`;

  const [bounds, today, minute, errs, avg, days, recent, last] = await Promise.all([
    db.execute<{ start: string; reset: string }>(sql`
      SELECT ${dayStart} AS start,
             ((date_trunc('day', now() AT TIME ZONE ${tz}) + interval '1 day') AT TIME ZONE ${tz}) AS reset`),
    db.execute(sql`
      SELECT coalesce(sum(${calls}), 0) AS requests,
             coalesce(sum(input_tokens), 0) AS input,
             coalesce(sum(output_tokens), 0) AS output,
             coalesce(sum(thinking_tokens), 0) AS thinking,
             coalesce(sum(total_tokens), 0) AS total
      FROM ai_logs WHERE ${SITE} AND kind <> 'example' AND created_at >= ${dayStart}`),
    db.execute(sql`
      SELECT (SELECT coalesce(sum(${calls}), 0) FROM ai_logs WHERE ${SITE} AND kind <> 'example' AND created_at >= now() - interval '60 seconds')
           + (SELECT count(*) FROM ai_errors WHERE ${SITE} AND code NOT IN ('quota', 'rate_limited') AND created_at >= now() - interval '60 seconds') AS requests,
             (SELECT coalesce(sum(total_tokens), 0) FROM ai_logs WHERE ${SITE} AND created_at >= now() - interval '60 seconds') AS tokens`),
    db.execute(sql`
      SELECT count(*) FILTER (WHERE code NOT IN ('quota', 'rate_limited') AND created_at >= ${dayStart}) AS failed_today,
             count(*) FILTER (WHERE code IN ('quota', 'rate_limited') AND created_at >= ${dayStart}) AS limited_today,
             count(*) FILTER (WHERE code IN ('quota', 'rate_limited')) AS limited_14d
      FROM ai_errors WHERE ${SITE} AND created_at >= ${dayStart} - interval '13 days'`),
    db.execute(sql`
      SELECT kind, sum(${calls}) AS calls,
             coalesce(sum(input_tokens), 0) AS input, coalesce(sum(output_tokens), 0) AS output,
             coalesce(sum(total_tokens), 0) AS total, coalesce(sum(thinking_tokens), 0) AS thinking
      FROM ai_logs
      WHERE ${SITE} AND kind <> 'example' AND total_tokens IS NOT NULL AND created_at >= ${dayStart} - interval '13 days'
      GROUP BY kind`),
    db.execute(sql`
      WITH days AS (
        SELECT generate_series((now() AT TIME ZONE ${tz})::date - 13, (now() AT TIME ZONE ${tz})::date, interval '1 day')::date AS day
      ), l AS (
        SELECT (created_at AT TIME ZONE ${tz})::date AS day, sum(${calls}) AS calls, coalesce(sum(total_tokens), 0) AS tokens
        FROM ai_logs WHERE ${SITE} AND kind <> 'example' AND created_at >= now() - interval '15 days' GROUP BY 1
      ), e AS (
        SELECT (created_at AT TIME ZONE ${tz})::date AS day,
               count(*) FILTER (WHERE code NOT IN ('quota', 'rate_limited')) AS calls,
               count(*) FILTER (WHERE code IN ('quota', 'rate_limited')) AS limited
        FROM ai_errors WHERE ${SITE} AND created_at >= now() - interval '15 days' GROUP BY 1
      )
      SELECT to_char(days.day, 'YYYY-MM-DD') AS day,
             coalesce(l.calls, 0) + coalesce(e.calls, 0) AS requests,
             coalesce(l.tokens, 0) AS tokens,
             coalesce(e.limited, 0) AS limited
      FROM days LEFT JOIN l USING (day) LEFT JOIN e USING (day)
      ORDER BY days.day`),
    db.execute(sql`
      SELECT l.id, l.created_at, l.kind, l.model, l.input_tokens, l.output_tokens, l.thinking_tokens,
             l.total_tokens, l.duration_ms, l.api_calls, u.email
      FROM ai_logs l LEFT JOIN users u ON u.id = l.user_id
      WHERE coalesce(l.key_source, 'site') = 'site' AND l.kind <> 'example'
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT 20`),
    db.execute(sql`SELECT created_at, code, message FROM ai_errors WHERE ${SITE} ORDER BY created_at DESC, id DESC LIMIT 1`),
  ]);

  const t = today.rows[0] ?? {};
  const e = errs.rows[0] ?? {};
  const averages = Object.fromEntries(USAGE_KINDS.map((k) => [k, null])) as UsageDashboard["averages"];
  let thinking14d = 0;
  for (const r of avg.rows) {
    const kind = String(r.kind);
    thinking14d += n(r.thinking);
    const c = n(r.calls);
    if ((USAGE_KINDS as readonly string[]).includes(kind) && c > 0) {
      averages[kind as UsageKind] = {
        calls: c,
        input: Math.round(n(r.input) / c),
        output: Math.round(n(r.output) / c),
        total: Math.round(n(r.total) / c),
      };
    }
  }
  const lastRow = last.rows[0];

  return {
    dayStart: toDate(bounds.rows[0].start),
    resetsAt: toDate(bounds.rows[0].reset),
    requestsToday: n(t.requests) + n(e.failed_today),
    requestsLastMinute: n(minute.rows[0]?.requests),
    tokensLastMinute: n(minute.rows[0]?.tokens),
    tokensToday: { input: n(t.input), output: n(t.output), thinking: n(t.thinking), total: n(t.total) },
    averages,
    thinking14d,
    rateLimitedToday: n(e.limited_today),
    rateLimited14d: n(e.limited_14d),
    lastFailure: lastRow
      ? { at: toDate(lastRow.created_at), code: String(lastRow.code), message: String(lastRow.message) }
      : null,
    days: days.rows.map((r) => ({ day: String(r.day), requests: n(r.requests), tokens: n(r.tokens), rateLimited: n(r.limited) })),
    recent: recent.rows.map((r) => ({
      id: n(r.id),
      createdAt: toDate(r.created_at),
      kind: String(r.kind),
      model: r.model == null ? null : String(r.model),
      inputTokens: r.input_tokens == null ? null : n(r.input_tokens),
      outputTokens: r.output_tokens == null ? null : n(r.output_tokens),
      thinkingTokens: r.thinking_tokens == null ? null : n(r.thinking_tokens),
      totalTokens: r.total_tokens == null ? null : n(r.total_tokens),
      durationMs: r.duration_ms == null ? null : n(r.duration_ms),
      apiCalls: r.api_calls == null ? null : n(r.api_calls),
      email: r.email == null ? null : String(r.email),
    })),
  };
}
