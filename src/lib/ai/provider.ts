import "server-only";
import { getAiEnv, type AiEnv } from "./config";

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
  constructor(code: AiErrorCode, message: string) {
    super(message);
    this.name = "AiError";
    this.code = code;
  }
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
}

export const AI_TIMEOUT_MS = 30_000;

export async function generate(opts: GenerateOptions): Promise<string> {
  const env = getAiEnv();
  if (!env) throw new AiError("not_configured", "AI is not configured (AI_API_KEY is empty).");
  const timeoutMs = opts.timeoutMs ?? AI_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);
  try {
    return env.provider === "gemini" ? await callGemini(env, opts, signal) : await callOpenAiCompatible(env, opts, signal);
  } catch (err) {
    if (err instanceof AiError) throw err;
    const name = err && typeof err === "object" && "name" in err ? String(err.name) : "";
    if (name === "TimeoutError" || name === "AbortError") {
      throw new AiError("timeout", `The AI provider did not answer within ${Math.round(timeoutMs / 1000)}s.`);
    }
    const detail = err instanceof Error ? err.message : String(err);
    throw new AiError("provider_error", scrub(`Could not reach the AI provider: ${detail}`, env.apiKey));
  }
}

/* ------------------------------------------------------------------ */
/* Gemini                                                              */
/* ------------------------------------------------------------------ */

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

async function callGemini(env: AiEnv, opts: GenerateOptions, signal: AbortSignal): Promise<string> {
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
  return text;
}

/* ------------------------------------------------------------------ */
/* OpenAI-compatible (Groq, OpenRouter, ...)                           */
/* ------------------------------------------------------------------ */

interface ChatResponse {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
}

async function callOpenAiCompatible(env: AiEnv, opts: GenerateOptions, signal: AbortSignal): Promise<string> {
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
  return text;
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
  if (res.status === 429) return new AiError("rate_limited", `The AI provider's rate limit was reached (${status}).`);
  return new AiError("provider_error", `The AI provider returned an error (${status}).`);
}

/** Removes the API key from text, in case a provider or network error ever echoes it. */
function scrub(text: string, apiKey: string): string {
  return apiKey.length >= 8 ? text.split(apiKey).join("[redacted]") : text;
}
