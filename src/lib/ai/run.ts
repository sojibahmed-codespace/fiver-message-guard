import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeMessage, type Finding, type PolicyConfig } from "@/lib/analyzer";
import { SPLIT_WORD_RULE_ID } from "@/lib/rules";
import { buildRetryPrompt, type Prompt } from "./prompts";
import { AI_TIMEOUT_MS, AiError, generate, type AiCredentials } from "./provider";
import { addCall, emptyUsage, type CallUsage } from "./usage";

/**
 * Shared by the AI API routes: one checked AI answer (generate → parse → re-check with
 * our own analyzer → retry once), plus the JSON error responses.
 */

const splitCount = (findings: Finding[]) => findings.filter((f) => f.ruleId === SPLIT_WORD_RULE_ID).length;

/** Total time for both tries; routes set `maxDuration = 60`, so keep this under it. */
const BUDGET_MS = 55_000;
/** Don't start the second try with less time than this left. */
const MIN_RETRY_MS = 8_000;

/** What every parsed answer has: the message to check, and notes for the user. */
export interface AiText {
  text: string;
  notes: string;
}

export type CheckedAnswer<T extends AiText = AiText> = T & {
  /** High and medium issues our analyzer still finds in the text. */
  serious: Finding[];
  retried: boolean;
  /** Tokens, time and provider calls of both tries together (save with usageColumns()). */
  usage: CallUsage;
};

export interface CheckedOptions<T extends AiText = AiText> {
  /** Which key and model to use: the site's, or the user's own (see withAi in access.ts). */
  creds: AiCredentials;
  policy: PolicyConfig;
  customWords?: string[];
  temperature?: number;
  maxOutputTokens?: number;
  /** Shown in server logs, e.g. "polish". */
  label: string;
  /** Reads the model's answer. Defaults to parseAiOutput ({ text, notes }). */
  parse?: (raw: string) => T;
  /** The text our analyzer checks. Defaults to the answer's text. */
  checkText?: (answer: T) => string;
}

/**
 * Asks the AI, re-checks the answer and retries once (listing the problems) if high or
 * medium issues remain and there is time left. Errors from the first try are thrown, so
 * the caller can refund the use; a failed retry keeps the first answer.
 */
export async function generateChecked<T extends AiText = AiText>(prompt: Prompt, opts: CheckedOptions<T>): Promise<CheckedAnswer<T>> {
  const started = Date.now();
  const parse = opts.parse ?? (parseAiOutput as unknown as (raw: string) => T);
  let usage = emptyUsage();
  const attempt = async (p: Prompt, timeoutMs: number) => {
    const res = await generate(opts.creds, {
      ...p,
      json: true,
      timeoutMs,
      temperature: opts.temperature,
      maxOutputTokens: opts.maxOutputTokens,
      kind: opts.label,
    });
    usage = addCall(usage, res);
    const out = parse(res.text);
    const left = analyzeMessage(opts.checkText ? opts.checkText(out) : out.text, opts.customWords ?? [], opts.policy).findings;
    return { ...out, serious: left.filter((f) => f.severity !== "low") };
  };

  let best = await attempt(prompt, AI_TIMEOUT_MS);
  let retried = false;
  const timeLeft = BUDGET_MS - (Date.now() - started);
  if (best.serious.length && timeLeft >= MIN_RETRY_MS) {
    retried = true;
    try {
      const second = await attempt(buildRetryPrompt(prompt, best.text, best.serious), Math.min(AI_TIMEOUT_MS, timeLeft));
      // A split word ("Con-tact") is the worst problem, so the answer with fewer of them wins.
      const rank = (a: typeof best) => [splitCount(a.serious), a.serious.length];
      const [s2, n2] = rank(second);
      const [s1, n1] = rank(best);
      if (s2 < s1 || (s2 === s1 && n2 <= n1)) best = second;
    } catch (err) {
      // Keep the first answer; the user still sees which problems are left.
      logAiError(opts.label, err);
    }
  }
  return { ...best, retried, usage };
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

/** Removes a markdown code fence around the model's answer. */
function stripFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

/** The first JSON object in the model's answer that matches the schema, or null. */
export function parseJsonAnswer<T extends z.ZodTypeAny>(raw: string, schema: T): z.output<T> | null {
  const cleaned = stripFence(raw);
  for (const candidate of [cleaned, cleaned.match(/\{[\s\S]*\}/)?.[0]]) {
    if (!candidate) continue;
    try {
      const r = schema.safeParse(JSON.parse(candidate));
      if (r.success) return r.data;
    } catch {}
  }
  return null;
}

/** Reads the model's JSON answer ({ text, notes }); falls back to the raw text when it isn't valid JSON. */
export function parseAiOutput(raw: string): AiText {
  const cleaned = stripFence(raw);
  const parsed = parseJsonAnswer(cleaned, outputSchema);
  if (parsed) return { text: normalize(parsed.text), notes: parsed.notes };
  // JSON cut off (e.g. the token cap was reached): keep the "text" value that did arrive.
  const partial = cleaned.match(/^\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)*)/)?.[1];
  if (partial) {
    try {
      return { text: normalize(JSON.parse(`"${partial.replace(/\\$/, "")}"`)), notes: "" };
    } catch {}
  }
  return { text: normalize(cleaned), notes: "" };
}

/**
 * The Fiverr inbox shows plain text, so remove markdown and em dashes the model may still
 * write (the prompts already ask for plain text; this is the safety net). Links stay as they are.
 */
export function toPlainText(text: string): string {
  return (
    text
      // [label](https://...) → the link (or "label: link" when the label says something else)
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label: string, url: string) =>
        label.trim() === url || label.trim() === url.replace(/^https?:\/\//, "") ? url : `${label}: ${url}`,
      )
      .replace(/\*\*([^*\n]+)\*\*/g, "$1")
      .replace(/(^|[^\w])__([^_\n]+)__(?=[^\w]|$)/g, "$1$2")
      .replace(/`([^`\n]+)`/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      // Em and en dashes: a range between numbers becomes "-", anything else a comma.
      .replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2")
      .replace(/\s*—\s*/g, ", ")
      .replace(/\s+–\s+/g, ", ")
      .replace(/,\s*([.!?,;:])/g, "$1")
      .replace(/[ \t]{2,}/g, " ")
  );
}

export const normalize = (text: string) => toPlainText(text.replace(/\r\n?/g, "\n")).trim().slice(0, 8000);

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

/** The friendly message when a daily limit is reached; `canAddKey`: the user could add their own key instead. */
export function limitMessage(reason: "user_limit" | "site_limit" | "key_cap", what: string, canAddKey = false): string {
  if (reason === "key_cap") return "You've reached today's safety limit for requests with your own key. More tomorrow!";
  if (canAddKey) return "Daily limit reached. Add your own free Gemini key for unlimited use.";
  return reason === "user_limit"
    ? `You've used all your ${what} for today. More tomorrow!`
    : "AI has reached its daily limit for the whole site. Please try again tomorrow.";
}

export function limitResponse(reason: "user_limit" | "site_limit" | "key_cap", what: string, canAddKey = false) {
  return fail(429, "limit", limitMessage(reason, what, canAddKey), { remaining: 0, addKey: canAddKey });
}

export function logAiError(label: string, err: unknown) {
  // AiError messages never contain the API key (see provider.ts).
  const code = err instanceof AiError ? err.code : "unexpected";
  console.error(`AI ${label} failed [${code}]:`, err instanceof Error ? err.message : err);
}

/** Logs the error and returns the friendly message for it (used by routes and server actions). */
export function aiErrorInfo(label: string, err: unknown): { status: number; code: "disabled" | "busy"; error: string } {
  logAiError(label, err);
  const code = err instanceof AiError ? err.code : "provider_error";
  if (code === "not_configured") return { status: 403, code: "disabled", error: "AI is not available right now." };
  if (code === "timeout") return { status: 503, code: "busy", error: "AI took too long to answer. Please try again." };
  if (code === "quota") return { status: 503, code: "busy", error: "AI is busy right now. Please try again in a minute." };
  return { status: 503, code: "busy", error: "AI is busy right now. Please try again later." };
}

export function aiErrorResponse(label: string, err: unknown) {
  const { status, code, error } = aiErrorInfo(label, err);
  return fail(status, code, error);
}
