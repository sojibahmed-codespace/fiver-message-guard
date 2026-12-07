import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeMessage, type Finding, type PolicyConfig } from "@/lib/analyzer";
import { buildRetryPrompt, type Prompt } from "./prompts";
import { AI_TIMEOUT_MS, AiError, generate } from "./provider";

/**
 * Shared by the AI API routes: one checked AI answer (generate → parse → re-check with
 * our own analyzer → retry once), plus the JSON error responses.
 */

/** Total time for both tries; routes set `maxDuration = 60`, so keep this under it. */
const BUDGET_MS = 55_000;
/** Don't start the second try with less time than this left. */
const MIN_RETRY_MS = 8_000;

export interface CheckedAnswer {
  text: string;
  notes: string;
  /** High and medium issues our analyzer still finds in the text. */
  serious: Finding[];
  retried: boolean;
}

export interface CheckedOptions {
  policy: PolicyConfig;
  customWords?: string[];
  temperature?: number;
  maxOutputTokens?: number;
  /** Shown in server logs, e.g. "fix". */
  label: string;
}

/**
 * Asks the AI, re-checks the answer and retries once (listing the problems) if high or
 * medium issues remain and there is time left. Errors from the first try are thrown, so
 * the caller can refund the use; a failed retry keeps the first answer.
 */
export async function generateChecked(prompt: Prompt, opts: CheckedOptions): Promise<CheckedAnswer> {
  const started = Date.now();
  const attempt = async (p: Prompt, timeoutMs: number) => {
    const raw = await generate({ ...p, json: true, timeoutMs, temperature: opts.temperature, maxOutputTokens: opts.maxOutputTokens });
    const out = parseAiOutput(raw);
    const left = analyzeMessage(out.text, opts.customWords ?? [], opts.policy).findings;
    return { ...out, serious: left.filter((f) => f.severity !== "low") };
  };

  let best = await attempt(prompt, AI_TIMEOUT_MS);
  let retried = false;
  const timeLeft = BUDGET_MS - (Date.now() - started);
  if (best.serious.length && timeLeft >= MIN_RETRY_MS) {
    retried = true;
    try {
      const second = await attempt(buildRetryPrompt(prompt, best.text, best.serious), Math.min(AI_TIMEOUT_MS, timeLeft));
      if (second.serious.length <= best.serious.length) best = second;
    } catch (err) {
      // Keep the first answer; the user still sees what is left to fix.
      logAiError(opts.label, err);
    }
  }
  return { ...best, retried };
}

/* ------------------------------------------------------------------ */
/* Parsing the model's answer                                          */
/* ------------------------------------------------------------------ */

const outputSchema = z.object({
  text: z.string().trim().min(1),
  notes: z
    .string()
    .catch("")
    .transform((s) => s.trim().slice(0, 500)),
});

/** Reads the model's JSON answer ({ text, notes }); falls back to the raw text when it isn't valid JSON. */
export function parseAiOutput(raw: string): { text: string; notes: string } {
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
  // JSON cut off (e.g. the token cap was reached): keep the "text" value that did arrive.
  const partial = cleaned.match(/^\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)*)/)?.[1];
  if (partial) {
    try {
      return { text: normalize(JSON.parse(`"${partial.replace(/\\$/, "")}"`)), notes: "" };
    } catch {}
  }
  return { text: normalize(cleaned), notes: "" };
}

const normalize = (text: string) => text.replace(/\r\n?/g, "\n").trim().slice(0, 8000);

/* ------------------------------------------------------------------ */
/* Responses                                                           */
/* ------------------------------------------------------------------ */

export function fail(status: number, code: string, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, code, ...extra }, { status });
}

/** Reads and validates the JSON body; on failure, `response` is the 400 to return. */
export async function parseBody<T extends z.ZodTypeAny>(
  req: Request,
  schema: T,
): Promise<{ ok: true; data: z.output<T> } | { ok: false; response: NextResponse }> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return { ok: false, response: fail(400, "invalid", "Invalid request.") };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message;
    // Only show messages we wrote; zod's defaults ("Required", "Expected string", "Invalid enum value") aren't for users.
    const friendly = message && !/^(Required|Expected|Invalid)/.test(message) ? message : "Invalid request.";
    return { ok: false, response: fail(400, "invalid", friendly) };
  }
  return { ok: true, data: parsed.data };
}

export function limitResponse(reason: "user_limit" | "site_limit", what: string) {
  return fail(
    429,
    "limit",
    reason === "user_limit"
      ? `You've used all your ${what} for today. More tomorrow!`
      : "AI has reached its daily limit for the whole site. Please try again tomorrow.",
    { remaining: 0 },
  );
}

export function logAiError(label: string, err: unknown) {
  // AiError messages never contain the API key (see provider.ts).
  const code = err instanceof AiError ? err.code : "unexpected";
  console.error(`AI ${label} failed [${code}]:`, err instanceof Error ? err.message : err);
}

export function aiErrorResponse(label: string, err: unknown) {
  logAiError(label, err);
  const code = err instanceof AiError ? err.code : "provider_error";
  if (code === "not_configured") return fail(403, "disabled", "AI is not available right now.");
  if (code === "timeout") return fail(503, "busy", "AI took too long to answer. Please try again.");
  if (code === "rate_limited") return fail(503, "busy", "AI is busy right now. Please try again in a minute.");
  return fail(503, "busy", "AI is busy right now. Please try again later.");
}
