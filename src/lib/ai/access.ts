import "server-only";
import type { KeySource } from "@/db/schema";
import type { User } from "@/lib/auth";
import { userKeysEnabled, type AiSettings } from "./config";
import { AI_KEY_ANCHOR, type AiUserStatus } from "./constants";
import { markUserKeyFailed, markUserKeyUsed, resolveAi } from "./keys";
import { checkAndCount, checkUserKeyCap, getRemainingUses, refundUse, refundUserKeyUse } from "./limits";
import { AiError, type AiCredentials } from "./provider";
import { aiErrorInfo, limitMessage, logAiError } from "./run";

/**
 * Runs one AI request with the right key (docs/ai-plan.md Phase 3.5):
 *  - the user's own key: no per-user or site daily limit, only the admin's safety cap;
 *    on failure, once with the site key when "Use the site AI when my key fails" is on;
 *  - the site key: the normal daily limits.
 * A request that fails gives its use back. Never returns or logs a key.
 */

export type AiRunResult<T> =
  | {
      ok: true;
      value: T;
      /** The key that answered. */
      keySource: KeySource;
      /** Site AI uses left today; null = no per-user limit (admins, or the user's own key). */
      remaining: number | null;
      /** The user's key failed and the site AI answered instead. */
      fellBack: boolean;
    }
  | {
      ok: false;
      status: number;
      code: "disabled" | "key_required" | "limit" | "invalid_key" | "quota" | "busy";
      error: string;
      /** Extra JSON fields for the browser (e.g. { addKey: true, remaining: 0 }). */
      extra: Record<string, unknown>;
    };

const KEY_MESSAGES = {
  invalid_key: "Your API key was rejected. Check it in your account.",
  quota: "Your key's free limit is used up for now.",
} as const;

/** Our own short text for a failed request with the user's key (saved as last_error; never the provider's raw text). */
function userKeyErrorText(err: unknown): string {
  const code = err instanceof AiError ? err.code : "provider_error";
  if (code === "invalid_key") return KEY_MESSAGES.invalid_key;
  if (code === "quota") return KEY_MESSAGES.quota;
  if (code === "timeout") return "The AI provider did not answer in time.";
  return "The AI provider returned an error.";
}

/**
 * @param what  the name of the daily allowance in limit messages, e.g. "AI uses"
 * @param run   the AI work; it must use the credentials it receives
 */
export async function withAi<T>(
  user: Pick<User, "id" | "role">,
  settings: AiSettings,
  label: string,
  what: string,
  run: (creds: AiCredentials) => Promise<T>,
): Promise<AiRunResult<T>> {
  const resolved = await resolveAi(user, settings);
  if (!resolved.ok) {
    return resolved.reason === "key_required"
      ? { ok: false, status: 403, code: "key_required", error: "Add your own AI key to use AI.", extra: { addKey: true, link: AI_KEY_ANCHOR } }
      : { ok: false, status: 403, code: "disabled", error: settings.enabled ? "AI is not available right now." : "AI is turned off right now.", extra: {} };
  }
  const { fallback } = resolved;
  const creds: AiCredentials = {
    source: resolved.source,
    provider: resolved.provider,
    apiKey: resolved.apiKey,
    model: resolved.model,
    baseUrl: resolved.baseUrl,
  };

  if (creds.source === "user") {
    const cap = await checkUserKeyCap(user.id, settings.userKeySafetyCap);
    if (!cap.ok) return { ok: false, status: 429, code: "limit", error: limitMessage("key_cap", what), extra: { remaining: 0 } };
    try {
      const value = await run(creds);
      await markUserKeyUsed(user.id).catch(() => {});
      return { ok: true, value, keySource: "user", remaining: null, fellBack: false };
    } catch (err) {
      await refundUserKeyUse(user.id, cap.day).catch(() => {});
      if (!(err instanceof AiError)) throw err;
      await markUserKeyFailed(user.id, userKeyErrorText(err)).catch(() => {});
      if (!fallback) {
        if (err.code === "invalid_key" || err.code === "quota") {
          logAiError(`${label} (own key)`, err);
          return { ok: false, status: err.code === "quota" ? 429 : 400, code: err.code, error: KEY_MESSAGES[err.code], extra: { link: AI_KEY_ANCHOR } };
        }
        const info = aiErrorInfo(`${label} (own key)`, err);
        return { ok: false, status: info.status, code: info.code, error: info.error, extra: {} };
      }
      logAiError(`${label} (own key, trying the site AI)`, err);
      const site = await runWithSite(user, settings, label, what, fallback, run, false);
      return site.ok ? { ...site, fellBack: true } : site;
    }
  }
  return runWithSite(user, settings, label, what, creds, run, true);
}

/** What the AI buttons show for this user (badge "Your key" / "Site AI · N left"). Never contains a key. */
export async function getAiUserStatus(user: Pick<User, "id" | "role">, settings: AiSettings): Promise<AiUserStatus> {
  const canAddKey = settings.enabled && userKeysEnabled(settings);
  const resolved = await resolveAi(user, settings);
  if (!resolved.ok) return { available: false, source: null, remaining: null, canAddKey, keyRequired: resolved.reason === "key_required" };
  if (resolved.source === "user") return { available: true, source: "user", remaining: null, canAddKey, keyRequired: false };
  return { available: true, source: "site", remaining: await getRemainingUses(user, settings), canAddKey, keyRequired: false };
}

async function runWithSite<T>(
  user: Pick<User, "id" | "role">,
  settings: AiSettings,
  label: string,
  what: string,
  creds: AiCredentials,
  run: (creds: AiCredentials) => Promise<T>,
  /** False when the user already has a key (it just failed), so don't suggest adding one. */
  mayHaveNoKey: boolean,
): Promise<AiRunResult<T>> {
  const limit = await checkAndCount(user, settings);
  if (!limit.ok) {
    const canAddKey = mayHaveNoKey && userKeysEnabled(settings);
    return { ok: false, status: 429, code: "limit", error: limitMessage(limit.reason, what, canAddKey), extra: { remaining: 0, addKey: canAddKey, ...(canAddKey ? { link: AI_KEY_ANCHOR } : {}) } };
  }
  try {
    const value = await run(creds);
    return { ok: true, value, keySource: "site", remaining: limit.remaining, fellBack: false };
  } catch (err) {
    await refundUse(user.id, limit.day).catch(() => {});
    if (!(err instanceof AiError)) throw err;
    const info = aiErrorInfo(label, err);
    return { ok: false, status: info.status, code: info.code, error: info.error, extra: {} };
  }
}
