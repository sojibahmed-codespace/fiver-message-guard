import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { analyzeMessage } from "@/lib/analyzer";
import { getCurrentUser } from "@/lib/auth";
import { getPolicyConfig } from "@/lib/data";
import { getAiEnv, getAiSettings } from "@/lib/ai/config";
import { AI_MAX_MESSAGE } from "@/lib/ai/constants";
import { checkAndCount, refundUse } from "@/lib/ai/limits";
import { buildFixPrompt, buildFixRetryPrompt, type Prompt } from "@/lib/ai/prompts";
import { AI_TIMEOUT_MS, AiError, generate } from "@/lib/ai/provider";

/** Up to two AI calls of at most 30 seconds each. */
export const maxDuration = 60;

/** Total time budget for both tries, kept under maxDuration. */
const BUDGET_MS = 55_000;
/** Don't start the second try with less time than this left. */
const MIN_RETRY_MS = 8_000;

const bodySchema = z.object({
  message: z
    .string({ required_error: "Type a message first." })
    .trim()
    .min(1, "Type a message first.")
    .max(AI_MAX_MESSAGE, `Your message is too long for AI. The limit is ${AI_MAX_MESSAGE.toLocaleString("en-US")} characters.`),
  /** The user's own blocked words (saved in their browser), so the rewrite avoids them too. */
  customWords: z.array(z.string().trim().min(1).max(60)).max(100).default([]),
});

const outputSchema = z.object({
  text: z.string().trim().min(1),
  notes: z
    .string()
    .catch("")
    .transform((s) => s.trim().slice(0, 500)),
});

function fail(status: number, code: string, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, code, ...extra }, { status });
}

/**
 * POST /api/ai/fix
 * Body: { message: string, customWords?: string[] }
 * Rewrites a message so it follows Fiverr's rules. Requires sign-in.
 * Returns { id, text, notes, issuesLeft, remaining }.
 */
export async function POST(req: Request) {
  /** Set once a use is counted, so any later failure gives it back. */
  let counted: { userId: number; day: string } | null = null;
  try {
    const user = await getCurrentUser();
    if (!user) return fail(401, "unauthorized", "Sign in to use AI.");

    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return fail(400, "invalid", "Invalid request.");
    }
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) return fail(400, "invalid", parsed.error.issues[0]?.message ?? "Invalid request.");
    const { message, customWords } = parsed.data;

    const env = getAiEnv();
    if (!env) return fail(403, "disabled", "AI is not available right now.");
    const [settings, policy] = await Promise.all([getAiSettings(), getPolicyConfig()]);
    if (!settings.enabled) return fail(403, "disabled", "AI is turned off right now.");

    const issues = analyzeMessage(message, customWords, policy).findings;
    if (!issues.length) return fail(422, "no_issues", "This message has no policy issues to fix.");

    const limit = await checkAndCount(user, settings);
    if (!limit.ok) {
      return fail(
        429,
        "limit",
        limit.reason === "user_limit"
          ? "You've used all your AI fixes for today. More tomorrow!"
          : "AI has reached its daily limit for the whole site. Please try again tomorrow.",
        { remaining: 0 },
      );
    }
    counted = { userId: user.id, day: limit.day };

    /** One AI call: generate, parse, re-check with our own analyzer. */
    const attempt = async (p: Prompt, timeoutMs: number) => {
      const raw = await generate({ ...p, json: true, timeoutMs });
      const out = parseOutput(raw);
      const left = analyzeMessage(out.text, customWords, policy).findings;
      return { ...out, serious: left.filter((f) => f.severity !== "low") };
    };

    const started = Date.now();
    let best: Awaited<ReturnType<typeof attempt>>;
    let retried = false;
    try {
      const prompt = await buildFixPrompt(message, issues, { policy, settings });
      best = await attempt(prompt, AI_TIMEOUT_MS);

      const timeLeft = BUDGET_MS - (Date.now() - started);
      if (best.serious.length && timeLeft >= MIN_RETRY_MS) {
        retried = true;
        try {
          const second = await attempt(buildFixRetryPrompt(prompt, best.text, best.serious), Math.min(AI_TIMEOUT_MS, timeLeft));
          if (second.serious.length <= best.serious.length) best = second;
        } catch (err) {
          // Keep the first answer; the user still sees what is left to fix.
          logAiError(err);
        }
      }
    } catch (err) {
      await refundUse(user.id, limit.day).catch(() => {});
      counted = null;
      return aiErrorResponse(err);
    }

    const db = await getDb();
    const [log] = await db
      .insert(schema.aiLogs)
      .values({
        userId: user.id,
        kind: "fix",
        input: message,
        context: {
          issues: issues.map((f) => ({ ruleId: f.ruleId, severity: f.severity, match: f.match })),
          retried,
          provider: env.provider,
          model: env.model,
        },
        output: best.text,
        passedCheck: best.serious.length === 0,
      })
      .returning({ id: schema.aiLogs.id });

    return NextResponse.json({
      id: log.id,
      text: best.text,
      notes: best.notes,
      issuesLeft: best.serious.length,
      remaining: limit.remaining,
    });
  } catch (err) {
    console.error("POST /api/ai/fix failed:", err instanceof Error ? err.message : err);
    if (counted) await refundUse(counted.userId, counted.day).catch(() => {});
    return fail(500, "server_error", "Something went wrong. Please try again.");
  }
}

/** Reads the model's JSON answer; falls back to the raw text when it isn't valid JSON. */
function parseOutput(raw: string): { text: string; notes: string } {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  for (const candidate of [cleaned, cleaned.match(/\{[\s\S]*\}/)?.[0]]) {
    if (!candidate) continue;
    try {
      const r = outputSchema.safeParse(JSON.parse(candidate));
      if (r.success) return { text: normalize(r.data.text), notes: r.data.notes };
    } catch {}
  }
  return { text: normalize(cleaned), notes: "" };
}

const normalize = (text: string) => text.replace(/\r\n?/g, "\n").trim().slice(0, 8000);

function logAiError(err: unknown) {
  // AiError messages never contain the API key (see provider.ts).
  const code = err instanceof AiError ? err.code : "unexpected";
  console.error(`AI fix failed [${code}]:`, err instanceof Error ? err.message : err);
}

function aiErrorResponse(err: unknown) {
  logAiError(err);
  const code = err instanceof AiError ? err.code : "provider_error";
  if (code === "not_configured") return fail(403, "disabled", "AI is not available right now.");
  if (code === "timeout") return fail(503, "busy", "AI took too long to answer. Please try again.");
  if (code === "rate_limited") return fail(503, "busy", "AI is busy right now. Please try again in a minute.");
  return fail(503, "busy", "AI is busy right now. Please try again later.");
}
