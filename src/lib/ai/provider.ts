import "server-only";
import { getAiEnv, type AiEnv } from "./config";
import { recordAiFailure } from "./usage";

/**
 * One small interface over the AI providers, using fetch (no SDK packages).
 *  - "gemini": Google Generative Language REST API (Google AI Studio key)
 *  - "openai-compatible": any /chat/completions API (Groq, OpenRouter, ...)
 *
 * The API key is only sent in request headers and is removed from every error message.
 */

export type AiErrorCode = "not_configured" | "rate_limited" | "timeout" | "provider_error";

export class AiError extends Error {
  readonly code: AiErrorCode;
  /** HTTP status from the provider, when it answered with an error. */
  readonly httpStatus: number | null;
  constructor(code: AiErrorCode, message: string, httpStatus: number | null = null) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

/** Token counts the provider reported for one call (null when it didn't say). */
export interface AiUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  thinkingTokens: number | null;
  totalTokens: number | null;
}

export interface GenerateResult {
  text: string;
  usage: AiUsage;
  /** Time spent waiting for the provider, in milliseconds. */
  durationMs: number;
  model: string;
}

export interface GenerateOptions {
  system: string;
  prompt: string;
  /** Ask the model to answer with a single JSON object. */
  json?: boolean;
  temperature?: number;
  /** Cap on the answer's length, in tokens. Keeps answers (and quota use) small. */
  maxOutputTokens?: number;
  /** Defaults to AI_TIMEOUT_MS. */
  timeoutMs?: number;
  /** What the call is for ("polish", "reply", "template", "test"); a failed call is saved under it. */
  kind?: string;
}

export const AI_TIMEOUT_MS = 30_000;

/** One provider call. Failed calls are saved to ai_errors (for the admin "AI usage" page) and rethrown as AiError. */
export async function generate(opts: GenerateOptions): Promise<GenerateResult> {
  const env = getAiEnv();
  if (!env) throw new AiError("not_configured", "AI is not configured (AI_API_KEY is empty).");
  const timeoutMs = opts.timeoutMs ?? AI_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);
  const started = Date.now();
  try {
    const { text, usage } =
      env.provider === "gemini" ? await callGemini(env, opts, signal) : await callOpenAiCompatible(env, opts, signal);
    return { text, usage, durationMs: Date.now() - started, model: env.model };
  } catch (err) {
    const error = toAiError(err, timeoutMs, env.apiKey);
    await recordAiFailure({
      kind: opts.kind ?? "other",
      code: error.code,
      httpStatus: error.httpStatus,
      model: env.model,
      durationMs: Date.now() - started,
      message: error.message,
    });
    throw error;
  }
}

function toAiError(err: unknown, timeoutMs: number, apiKey: string): AiError {
  if (err instanceof AiError) return err;
  const name = err && typeof err === "object" && "name" in err ? String(err.name) : "";
  if (name === "TimeoutError" || name === "AbortError") {
    return new AiError("timeout", `The AI provider did not answer within ${Math.round(timeoutMs / 1000)}s.`);
  }
  const detail = err instanceof Error ? err.message : String(err);
  return new AiError("provider_error", scrub(`Could not reach the AI provider: ${detail}`, apiKey));
}

/** A non-negative whole number, or null. */
const tokens = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n) : null);

/* ------------------------------------------------------------------ */
/* Gemini                                                              */
/* ------------------------------------------------------------------ */

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; totalTokenCount?: number };
}

async function callGemini(env: AiEnv, opts: GenerateOptions, signal: AbortSignal): Promise<{ text: string; usage: AiUsage }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.model)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    // The key goes in a header, not the URL, so it never shows up in URL logs.
    headers: { "content-type": "application/json", "x-goog-api-key": env.apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
      generationConfig: {
        temperature: opts.temperature ?? 0.4,
        ...(opts.maxOutputTokens ? { maxOutputTokens: opts.maxOutputTokens } : {}),
        ...(opts.json ? { responseMimeType: "application/json" } : {}),
      },
    }),
    signal,
    cache: "no-store",
  });
  if (!res.ok) throw await httpError(res, env.apiKey);

  const data = (await res.json()) as GeminiResponse;
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("")
    .trim();
  if (!text) {
    const why = data.promptFeedback?.blockReason ?? candidate?.finishReason ?? "empty answer";
    throw new AiError("provider_error", `Gemini returned no text (${why}).`);
  }
  const u = data.usageMetadata;
  return {
    text,
    usage: {
      inputTokens: tokens(u?.promptTokenCount),
      outputTokens: tokens(u?.candidatesTokenCount),
      // Absent when the model didn't think.
      thinkingTokens: u ? (tokens(u.thoughtsTokenCount) ?? 0) : null,
      totalTokens: tokens(u?.totalTokenCount),
    },
  };
}

/* ------------------------------------------------------------------ */
/* OpenAI-compatible (Groq, OpenRouter, ...)                           */
/* ------------------------------------------------------------------ */

interface ChatResponse {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
    completion_tokens_details?: { reasoning_tokens?: number };
  };
}

async function callOpenAiCompatible(env: AiEnv, opts: GenerateOptions, signal: AbortSignal): Promise<{ text: string; usage: AiUsage }> {
  const res = await fetch(`${env.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env.apiKey}` },
    body: JSON.stringify({
      model: env.model,
      temperature: opts.temperature ?? 0.4,
      ...(opts.maxOutputTokens ? { max_tokens: opts.maxOutputTokens } : {}),
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.prompt },
      ],
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    }),
    signal,
    cache: "no-store",
  });
  if (!res.ok) throw await httpError(res, env.apiKey);

  const data = (await res.json()) as ChatResponse;
  const choice = data.choices?.[0];
  // Reasoning models on some providers put their thinking in <think> tags.
  const text = (choice?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  if (!text) throw new AiError("provider_error", `The AI provider returned no text (${choice?.finish_reason ?? "empty answer"}).`);
  const u = data.usage;
  const thinking = tokens(u?.completion_tokens_details?.reasoning_tokens);
  return {
    text,
    usage: {
      inputTokens: tokens(u?.prompt_tokens),
      // completion_tokens includes reasoning tokens; report them apart, like Gemini does.
      outputTokens: tokens(u?.completion_tokens) === null ? null : Math.max(0, tokens(u?.completion_tokens)! - (thinking ?? 0)),
      thinkingTokens: u ? (thinking ?? 0) : null,
      totalTokens: tokens(u?.total_tokens),
    },
  };
}

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

async function httpError(res: Response, apiKey: string): Promise<AiError> {
  let detail = "";
  try {
    detail = await res.text();
    // Both APIs answer errors as { "error": { "message": "..." } }.
    const msg = (JSON.parse(detail) as { error?: { message?: unknown } } | null)?.error?.message;
    if (typeof msg === "string") detail = msg;
  } catch {}
  detail = scrub(detail.replace(/\s+/g, " ").trim().slice(0, 200), apiKey);
  const status = `HTTP ${res.status}${detail ? `: ${detail}` : ""}`;
  if (res.status === 429) return new AiError("rate_limited", `The AI provider's rate limit was reached (${status}).`, 429);
  return new AiError("provider_error", `The AI provider returned an error (${status}).`, res.status);
}

/** Removes the API key from text, in case a provider or network error ever echoes it. */
function scrub(text: string, apiKey: string): string {
  return apiKey.length >= 8 ? text.split(apiKey).join("[redacted]") : text;
}
