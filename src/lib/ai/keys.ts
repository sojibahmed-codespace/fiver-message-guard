import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import type { UserKeyProvider } from "@/db/schema";
import type { User } from "@/lib/auth";
import { USER_KEY_LENGTH } from "./constants";
import { DEFAULT_GEMINI_MODEL, getAiSettings, getSiteCredentials, userKeysEnabled, type AiSettings } from "./config";
import { listModels, type AiCredentials, type AiModelInfo } from "./provider";

/**
 * Users' own AI keys ("Bring your own key", docs/ai-plan.md Phase 3.5).
 *
 * The key is stored only encrypted: AES-256-GCM with AI_KEYS_SECRET (base64 of 32 bytes)
 * and a random 12-byte IV per save. THIS IS THE ONLY FILE THAT DECRYPTS KEYS. A decrypted
 * key is only handed to provider.ts for a request; it is never returned to the browser,
 * logged, put in an error message or exported.
 */

/* ------------------------------------------------------------------ */
/* Encryption                                                          */
/* ------------------------------------------------------------------ */

/** The 32-byte key from AI_KEYS_SECRET, or null when it is missing or invalid (the feature is off). */
function secret(): Buffer | null {
  const raw = process.env.AI_KEYS_SECRET?.trim();
  if (!raw || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

interface Encrypted {
  ciphertext: string;
  iv: string;
  tag: string;
}

function encrypt(plain: string, key: Buffer): Encrypted {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

/** The plain key, or null when it can't be read (e.g. AI_KEYS_SECRET was changed). Never throws. */
function decrypt(e: Encrypted): string | null {
  const key = secret();
  if (!key) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(e.iv, "base64"));
    decipher.setAuthTag(Buffer.from(e.tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(e.ciphertext, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Input checks (shared by the account page's actions)                 */
/* ------------------------------------------------------------------ */

export const userKeySchema = z
  .string()
  .trim()
  .min(USER_KEY_LENGTH.min, `The key looks too short (at least ${USER_KEY_LENGTH.min} characters).`)
  .max(USER_KEY_LENGTH.max, `The key looks too long (at most ${USER_KEY_LENGTH.max} characters).`)
  .regex(/^\S+$/, "The key can't contain spaces.");

export const providerSchema = z.enum(["gemini", "openai-compatible"]);

/** An https base URL for OpenAI-compatible providers, without a trailing slash. */
export const baseUrlSchema = z
  .string()
  .trim()
  .max(300)
  .url("Enter the provider's base URL, e.g. https://api.groq.com/openai/v1")
  .refine((u) => u.startsWith("https://"), "The base URL must start with https://")
  .transform((u) => u.replace(/\/+$/, ""));

export const modelSchema = z
  .string()
  .trim()
  .min(1, "Pick a model.")
  .max(120)
  .transform((m) => m.replace(/^models\//, ""));

/* ------------------------------------------------------------------ */
/* Reading and writing                                                 */
/* ------------------------------------------------------------------ */

/** What the account page may show about a saved key. Never contains the key. */
export interface MaskedUserKey {
  provider: UserKeyProvider;
  model: string;
  baseUrl: string | null;
  last4: string;
  enabled: boolean;
  fallbackToSite: boolean;
  lastUsedAt: string | null;
  lastError: string | null;
  /** False when the saved key can't be decrypted any more (AI_KEYS_SECRET changed). */
  readable: boolean;
}

export async function getMaskedUserKey(userId: number): Promise<MaskedUserKey | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.userAiKeys).where(eq(schema.userAiKeys.userId, userId));
  if (!row) return null;
  return {
    provider: row.provider,
    model: row.model,
    baseUrl: row.baseUrl,
    last4: row.keyLast4,
    enabled: row.enabled,
    fallbackToSite: row.fallbackToSite,
    lastUsedAt: row.lastUsedAt ? new Date(row.lastUsedAt).toISOString() : null,
    lastError: row.lastError,
    readable: decrypt({ ciphertext: row.keyCiphertext, iv: row.keyIv, tag: row.keyTag }) !== null,
  };
}

/** Saves (or replaces) the user's key, encrypted. The switches keep their values on a replace. */
export async function saveUserKey(
  userId: number,
  input: { provider: UserKeyProvider; apiKey: string; model: string; baseUrl: string | null },
): Promise<void> {
  const key = secret();
  if (!key) throw new Error("Own AI keys are turned off (AI_KEYS_SECRET is missing or invalid).");
  const e = encrypt(input.apiKey, key);
  const values = {
    provider: input.provider,
    model: input.model,
    baseUrl: input.provider === "openai-compatible" ? input.baseUrl : null,
    keyCiphertext: e.ciphertext,
    keyIv: e.iv,
    keyTag: e.tag,
    keyLast4: input.apiKey.slice(-4),
    lastError: null,
    updatedAt: new Date(),
  };
  const db = await getDb();
  await db
    .insert(schema.userAiKeys)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: schema.userAiKeys.userId, set: values });
}

export async function removeUserKey(userId: number): Promise<void> {
  const db = await getDb();
  await db.delete(schema.userAiKeys).where(eq(schema.userAiKeys.userId, userId));
}

/** Model and the two switches. Returns false when the user has no saved key. */
export async function updateUserKeySettings(
  userId: number,
  patch: Partial<{ model: string; enabled: boolean; fallbackToSite: boolean }>,
): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .update(schema.userAiKeys)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(schema.userAiKeys.userId, userId))
    .returning({ userId: schema.userAiKeys.userId });
  return rows.length > 0;
}

/** The text models the user's saved key can use (for the model picker). Throws AiError; null when there is no readable key. */
export async function listUserKeyModels(userId: number): Promise<AiModelInfo[] | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.userAiKeys).where(eq(schema.userAiKeys.userId, userId));
  if (!row) return null;
  const apiKey = decrypt({ ciphertext: row.keyCiphertext, iv: row.keyIv, tag: row.keyTag });
  if (!apiKey) return null;
  return listModels({ provider: row.provider, apiKey, baseUrl: row.baseUrl ?? "" });
}

/** After a successful request with the user's key. */
export async function markUserKeyUsed(userId: number): Promise<void> {
  const db = await getDb();
  await db.update(schema.userAiKeys).set({ lastUsedAt: new Date(), lastError: null }).where(eq(schema.userAiKeys.userId, userId));
}

/** After a failed request with the user's key. `message` is our own friendly text, never the provider's raw error. */
export async function markUserKeyFailed(userId: number, message: string): Promise<void> {
  const db = await getDb();
  await db
    .update(schema.userAiKeys)
    .set({ lastUsedAt: new Date(), lastError: message.slice(0, 200) })
    .where(eq(schema.userAiKeys.userId, userId));
}

/** How many users have saved a key (admin page; a count only). */
export async function countUsersWithKeys(): Promise<number> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.userAiKeys);
  return Number(n);
}

/** Requests and tokens with the user's own key: today (UTC) and this month (UTC). */
export async function getUserKeyUsage(userId: number): Promise<{ today: { requests: number; tokens: number }; month: { requests: number; tokens: number } }> {
  const db = await getDb();
  const { rows } = await db.execute<Record<string, unknown>>(sql`
    SELECT coalesce(sum(coalesce(api_calls, 1)) FILTER (WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'), 0) AS today_requests,
           coalesce(sum(total_tokens) FILTER (WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'), 0) AS today_tokens,
           coalesce(sum(coalesce(api_calls, 1)), 0) AS month_requests,
           coalesce(sum(total_tokens), 0) AS month_tokens
    FROM ai_logs
    WHERE user_id = ${userId} AND key_source = 'user' AND kind <> 'example'
      AND created_at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`);
  const r = rows[0] ?? {};
  const n = (v: unknown) => Number(v ?? 0) || 0;
  return {
    today: { requests: n(r.today_requests), tokens: n(r.today_tokens) },
    month: { requests: n(r.month_requests), tokens: n(r.month_tokens) },
  };
}

/* ------------------------------------------------------------------ */
/* Which key a request uses                                            */
/* ------------------------------------------------------------------ */

export type ResolvedAi =
  | (AiCredentials & {
      ok: true;
      /** The site key to try once when the user's key fails ("Use the site AI when my key fails"), or null. */
      fallback: AiCredentials | null;
    })
  | {
      ok: false;
      /** "disabled": AI is off or not configured. "key_required": this user needs their own key. */
      reason: "disabled" | "key_required";
    };

/** The user's saved key, decrypted, if they have one, it's turned on and it can be read. */
async function readUserCredentials(userId: number): Promise<(AiCredentials & { fallbackToSite: boolean }) | null> {
  const db = await getDb();
  const [row] = await db.select().from(schema.userAiKeys).where(eq(schema.userAiKeys.userId, userId));
  if (!row || !row.enabled) return null;
  const apiKey = decrypt({ ciphertext: row.keyCiphertext, iv: row.keyIv, tag: row.keyTag });
  if (!apiKey) return null;
  return {
    source: "user",
    provider: row.provider,
    apiKey,
    model: row.model || (row.provider === "gemini" ? DEFAULT_GEMINI_MODEL : ""),
    baseUrl: row.baseUrl ?? "",
    fallbackToSite: row.fallbackToSite,
  };
}

/**
 * Which key and model a request from this user uses:
 *  - their own key when they saved one, it's turned on and the admin allows own keys;
 *  - otherwise the site key (with "require own keys" on, only for admins).
 */
export async function resolveAi(user: Pick<User, "id" | "role">, settings?: AiSettings): Promise<ResolvedAi> {
  const s = settings ?? (await getAiSettings());
  if (!s.enabled) return { ok: false, reason: "disabled" };
  const site = getSiteCredentials();
  const siteForUser = site && (!s.requireUserKeys || user.role === "admin") ? site : null;

  const own = userKeysEnabled(s) ? await readUserCredentials(user.id) : null;
  if (own) {
    const { fallbackToSite, ...creds } = own;
    return { ...creds, ok: true, fallback: fallbackToSite ? siteForUser : null };
  }
  if (siteForUser) return { ...siteForUser, ok: true, fallback: null };
  return { ok: false, reason: site && s.requireUserKeys && userKeysEnabled(s) ? "key_required" : "disabled" };
}
