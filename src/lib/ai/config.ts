import "server-only";
import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { CACHE_SECONDS, TAG } from "@/lib/cache-tags";
import type { AiCredentials } from "./provider";

/* ------------------------------------------------------------------ */
/* Environment (secrets: server only, never sent to the browser)       */
/* ------------------------------------------------------------------ */

export type AiProvider = "gemini" | "openai-compatible";

export interface AiEnv {
  provider: AiProvider;
  apiKey: string;
  model: string;
  /** Only for "openai-compatible", without a trailing slash. */
  baseUrl: string;
}

/**
 * Used when AI_MODEL is empty. "openai-compatible" has no default: set AI_MODEL.
 * Flash-Lite is fast (about 1s) and doesn't "think" first, which suits short rewrites. The
 * "-latest" alias keeps working when Google retires a model version.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";

let warned = false;
function warnOnce(message: string) {
  if (warned) return;
  warned = true;
  console.warn(`AI is off: ${message}`);
}

/** The AI provider settings from the environment, or null when AI is not (fully) configured. */
export function getAiEnv(): AiEnv | null {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) return null;

  const provider = (process.env.AI_PROVIDER?.trim() || "gemini").toLowerCase();
  if (provider !== "gemini" && provider !== "openai-compatible") {
    warnOnce(`AI_PROVIDER must be "gemini" or "openai-compatible".`);
    return null;
  }

  const model = (process.env.AI_MODEL?.trim() || (provider === "gemini" ? DEFAULT_GEMINI_MODEL : "")).replace(/^models\//, "");
  const baseUrl = (process.env.AI_BASE_URL?.trim() ?? "").replace(/\/+$/, "");
  if (provider === "openai-compatible" && (!model || !baseUrl)) {
    warnOnce("AI_PROVIDER=openai-compatible needs AI_MODEL and AI_BASE_URL.");
    return null;
  }
  return { provider, apiKey, model, baseUrl };
}

/* ------------------------------------------------------------------ */
/* Admin settings (settings table, key "ai")                           */
/* ------------------------------------------------------------------ */

export interface AiSettings {
  enabled: boolean;
  /** AI requests per user per day (UTC). Admins have no per-user limit. */
  perUserDailyLimit: number;
  /** AI requests for the whole site per day (UTC). Protects the free quota. */
  siteDailyLimit: number;
  /** Extra writing instructions from the site owner, added to every prompt. */
  styleGuide: string;
  /** How many approved examples to include in a prompt. */
  maxExamples: number;
  /** AI log entries still waiting for review ("new") are deleted after this many days. */
  logRetentionDays: number;
  /*
   * The provider's free-tier limits, as the admin entered them. Only used by the
   * "AI usage" page to warn at 80%; they don't block requests.
   */
  /** Requests per minute. */
  freeRpm: number;
  /** Requests per day (Google resets at midnight Pacific). */
  freeRpd: number;
  /** Tokens per minute. */
  freeTpm: number;
  /* Bring your own key (Phase 3.5) */
  /** Users may add their own AI key on their account page. */
  allowUserKeys: boolean;
  /** The site key is only for admins; other users need their own key. */
  requireUserKeys: boolean;
  /** Safety cap: requests per user per day (UTC) with their own key. */
  userKeySafetyCap: number;
}

const STYLE_PART = `Style:
- Voice: professional, friendly, supportive, human. Like an experienced freelancer talking to a client.
- Short and medium sentences. Active voice. Natural contractions.
- Common phrases: "I hope you're doing well!", "As per your instructions, ...", "I've completed the requested updates.", "Please take a look when you have a chance.", "If anything is unclear, just send me a message.", "I'm always happy to help!", "Thank you!"
- Project updates: say what's done, what the client should do next (if anything), where to find instructions, and how to ask for help.
- Tutorials: numbered steps in simple words. Don't invent menu names or features.
- Follow-ups: polite and patient. Never pressure the client or create false urgency.
- Avoid: repeating yourself, exaggeration ("amazing", "perfect"), heavy formality ("Kindly be informed"), em dashes, markdown.`;

const MESSAGE_RULES_END = `- Delivery: "I've completed all the requested tasks and I'm delivering the project now."
- Work in progress: "I'm currently working on ..." / "I've started working on ...".
- Questions to the client: "Could you please ...?" / "Would you like ...?"
- After an update, invite the client to check: "Please take a look when you have a chance."`;

/** From docs/ai/style-guide.md. Used until the admin saves their own (an empty saved value stays empty). */
export const DEFAULT_STYLE_GUIDE = `${STYLE_PART}

Message rules:
- Completed work: write every task as its own point that starts with "I've" + the matching verb: "I've completed ...", "I've updated ...", "I've added ...", "I've fixed ...", "I've built ...", "I've set up ...". When no verb fits better, use "I've completed ...".
- Several tasks: a numbered list where EVERY item starts with "I've ...". Don't write an intro line like "I've completed the following tasks:" followed by items without "I've".
- Only say something is done if the user's message says it is.
${MESSAGE_RULES_END}`;

/**
 * Earlier defaults, word for word. A saved style guide equal to one of these was never
 * edited by the admin, so the settings page offers to update it to the current default.
 * When DEFAULT_STYLE_GUIDE changes, add its old text here.
 */
const OLD_DEFAULT_STYLE_GUIDES = [
  STYLE_PART,
  `${STYLE_PART}

Message rules:
- Work updates start with the action: "I've completed ...", "I've updated ...", "I've added ...", "I've fixed ...", "I've set up ...". Use the verb that matches what was done. Only say something is done if the user's message says it is.
- When several tasks are done, use one opening line, then a short list: "I've completed the following updates:" followed by the items.
${MESSAGE_RULES_END}`,
];

const normalizeGuide = (s: string) => s.replace(/\r\n/g, "\n").trim();

/** True when the saved style guide is an unedited earlier default (not the current one). */
export function isOldDefaultStyleGuide(saved: string): boolean {
  const s = normalizeGuide(saved);
  return OLD_DEFAULT_STYLE_GUIDES.some((old) => normalizeGuide(old) === s);
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  enabled: true,
  perUserDailyLimit: 20,
  siteDailyLimit: 500,
  styleGuide: DEFAULT_STYLE_GUIDE,
  maxExamples: 5,
  logRetentionDays: 30,
  // Gemini Flash-Lite free tier at the time of writing; check yours in Google AI Studio.
  freeRpm: 15,
  freeRpd: 1000,
  freeTpm: 250_000,
  allowUserKeys: true,
  requireUserKeys: false,
  userKeySafetyCap: 1000,
};

const d = DEFAULT_AI_SETTINGS;

/** Each field falls back to its default when missing or invalid. */
export const aiSettingsSchema = z
  .object({
    enabled: z.boolean().catch(d.enabled),
    perUserDailyLimit: z.number().int().min(0).max(100_000).catch(d.perUserDailyLimit),
    siteDailyLimit: z.number().int().min(0).max(1_000_000).catch(d.siteDailyLimit),
    styleGuide: z.string().max(4000).catch(d.styleGuide),
    maxExamples: z.number().int().min(0).max(20).catch(d.maxExamples),
    logRetentionDays: z.number().int().min(1).max(3650).catch(d.logRetentionDays),
    freeRpm: z.number().int().min(1).max(1_000_000).catch(d.freeRpm),
    freeRpd: z.number().int().min(1).max(100_000_000).catch(d.freeRpd),
    freeTpm: z.number().int().min(1).max(1_000_000_000).catch(d.freeTpm),
    allowUserKeys: z.boolean().catch(d.allowUserKeys),
    requireUserKeys: z.boolean().catch(d.requireUserKeys),
    userKeySafetyCap: z.number().int().min(1).max(1_000_000).catch(d.userKeySafetyCap),
  })
  .catch(d);

/** The saved "ai" settings row, cached (tag "ai"; admin actions revalidate it after saving). */
const getSavedAiSettings = unstable_cache(
  async (): Promise<unknown> => {
    const db = await getDb();
    const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, "ai"));
    return row?.value ?? {};
  },
  ["ai-settings"],
  { tags: [TAG.ai], revalidate: CACHE_SECONDS },
);

export async function getAiSettings(): Promise<AiSettings> {
  return aiSettingsSchema.parse(await getSavedAiSettings());
}

/** What the admin panel may show about the AI setup. Never includes the key. */
export function getAiStatus(): { keySet: boolean; ready: boolean; provider: string; model: string } {
  const env = getAiEnv();
  const provider = (process.env.AI_PROVIDER?.trim() || "gemini").toLowerCase();
  return {
    keySet: !!process.env.AI_API_KEY?.trim(),
    ready: !!env,
    provider: env?.provider ?? provider,
    model: env?.model ?? (process.env.AI_MODEL?.trim() || (provider === "gemini" ? DEFAULT_GEMINI_MODEL : "")),
  };
}

/** The site's own AI key and model (from the environment), or null when it isn't configured. */
export function getSiteCredentials(): AiCredentials | null {
  const env = getAiEnv();
  return env ? { ...env, source: "site" } : null;
}

/**
 * True when users may add their own key: the admin allows it and AI_KEYS_SECRET is a valid
 * 32-byte base64 value. Doesn't decrypt anything (that is only done in keys.ts).
 */
export function userKeysSecretStatus(): "ok" | "missing" | "invalid" {
  const raw = process.env.AI_KEYS_SECRET?.trim();
  if (!raw) return "missing";
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return "invalid";
  return Buffer.from(raw, "base64").length === 32 ? "ok" : "invalid";
}

export function userKeysEnabled(settings: AiSettings): boolean {
  return settings.allowUserKeys && userKeysSecretStatus() === "ok";
}

/**
 * True when AI may work for someone on this site: AI is turned on, and the site key is
 * configured or users can bring their own. Whether it works for a given user is decided
 * per request (resolveAi in keys.ts).
 */
export async function isAiAvailable(): Promise<boolean> {
  const settings = await getAiSettings();
  if (!settings.enabled) return false;
  return !!getAiEnv() || userKeysEnabled(settings);
}
