"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { getAiEnv, getAiSettings, userKeysEnabled } from "@/lib/ai/config";
import {
  baseUrlSchema,
  listUserKeyModels,
  modelSchema,
  providerSchema,
  removeUserKey,
  saveUserKey,
  updateUserKeySettings,
  userKeySchema,
} from "@/lib/ai/keys";
import { AiError, listModels, type AiModelInfo } from "@/lib/ai/provider";

/**
 * Server actions for the account page's "Your AI key" card. Every action checks the
 * session (requireUser) and validates its input with zod. The key itself is never sent
 * back: results only hold model names and our own friendly messages.
 */

export type ModelsResult =
  | { ok: true; models: AiModelInfo[]; defaultModel: string; message: string }
  | { ok: false; error: string };

export type KeyActionResult = { ok: true; message: string } | { ok: false; error: string };

/* ---------- a small per-user limit on key tests (each one calls the provider) ---------- */

const TESTS_PER_MINUTE = 10;
const recentTests = new Map<number, number[]>();

function allowTest(userId: number): boolean {
  const now = Date.now();
  const recent = (recentTests.get(userId) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= TESTS_PER_MINUTE) {
    recentTests.set(userId, recent);
    return false;
  }
  recent.push(now);
  recentTests.set(userId, recent);
  // Keep the map small on a long-running server.
  if (recentTests.size > 5000) for (const [id, times] of recentTests) if (!times.some((t) => now - t < 60_000)) recentTests.delete(id);
  return true;
}

const TOO_MANY = "Too many tests. Please wait a minute and try again.";

/* ---------- helpers ---------- */

async function featureOn(): Promise<boolean> {
  const settings = await getAiSettings();
  return settings.enabled && userKeysEnabled(settings);
}
const OFF = "Own AI keys aren't available on this site right now.";

const keyInput = z
  .object({
    provider: providerSchema,
    apiKey: userKeySchema,
    baseUrl: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.provider !== "openai-compatible") return;
    const r = baseUrlSchema.safeParse(v.baseUrl ?? "");
    if (!r.success) ctx.addIssue({ code: "custom", path: ["baseUrl"], message: r.error.issues[0]?.message ?? "Enter the base URL." });
  })
  .transform((v) => ({ ...v, baseUrl: v.provider === "openai-compatible" ? baseUrlSchema.parse(v.baseUrl ?? "") : "" }));

const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Please check the form.";

/** Our own friendly text for a failed key check. Never includes the key or the provider's raw answer. */
function keyError(err: unknown): string {
  const code = err instanceof AiError ? err.code : "provider_error";
  if (code === "invalid_key") return "This key was rejected. Check that you copied the whole key.";
  if (code === "quota") return "This key's free limit is used up for now. Try again later.";
  if (code === "timeout") return "The AI provider didn't answer in time. Please try again.";
  return "Couldn't check the key with the AI provider. Check the provider (and base URL) and try again.";
}

/** The site's model when this key can use it, otherwise the first Flash-Lite, then Flash model, then the first one. */
function pickDefaultModel(models: AiModelInfo[], provider: string): string {
  const site = getAiEnv();
  const ids = models.map((m) => m.id);
  if (site && site.provider === provider && ids.includes(site.model)) return site.model;
  return (
    ids.find((id) => /flash-lite/i.test(id) && /latest/i.test(id)) ??
    ids.find((id) => /flash-lite/i.test(id)) ??
    ids.find((id) => /flash/i.test(id)) ??
    ids[0] ??
    ""
  );
}

/* ---------- actions ---------- */

/** Tests a key (lists its models; spends no generation quota). Nothing is saved. */
export async function testUserKey(input: { provider: string; apiKey: string; baseUrl?: string }): Promise<ModelsResult> {
  const user = await requireUser();
  if (!(await featureOn())) return { ok: false, error: OFF };
  const parsed = keyInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  if (!allowTest(user.id)) return { ok: false, error: TOO_MANY };

  try {
    const models = await listModels(parsed.data);
    if (!models.length) return { ok: false, error: "This key works, but it can't use any text models." };
    return {
      ok: true,
      models,
      defaultModel: pickDefaultModel(models, parsed.data.provider),
      message: `Works: ${models.length} ${models.length === 1 ? "model" : "models"} found.`,
    };
  } catch (err) {
    return { ok: false, error: keyError(err) };
  }
}

/** Saves the key (encrypted) after checking it again here, so an untested key is never saved. */
export async function saveUserKeyAction(input: { provider: string; apiKey: string; baseUrl?: string; model: string }): Promise<KeyActionResult> {
  const user = await requireUser();
  if (!(await featureOn())) return { ok: false, error: OFF };
  const parsed = keyInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const model = modelSchema.safeParse(input.model);
  if (!model.success) return { ok: false, error: firstIssue(model.error) };
  if (!allowTest(user.id)) return { ok: false, error: TOO_MANY };

  let models: AiModelInfo[];
  try {
    models = await listModels(parsed.data);
  } catch (err) {
    return { ok: false, error: keyError(err) };
  }
  if (!models.some((m) => m.id === model.data)) return { ok: false, error: "This key can't use that model. Test the key again and pick a model from the list." };

  await saveUserKey(user.id, {
    provider: parsed.data.provider,
    apiKey: parsed.data.apiKey,
    model: model.data,
    baseUrl: parsed.data.provider === "openai-compatible" ? parsed.data.baseUrl : null,
  });
  revalidatePath("/account");
  return { ok: true, message: "Your key is saved. AI now uses your key." };
}

/** The models the saved key can use, for changing the model later. */
export async function loadUserKeyModels(): Promise<ModelsResult> {
  const user = await requireUser();
  if (!(await featureOn())) return { ok: false, error: OFF };
  if (!allowTest(user.id)) return { ok: false, error: TOO_MANY };
  try {
    const models = await listUserKeyModels(user.id);
    if (!models) return { ok: false, error: "Your saved key can't be read any more. Please add it again." };
    return { ok: true, models, defaultModel: "", message: `${models.length} ${models.length === 1 ? "model" : "models"} available.` };
  } catch (err) {
    return { ok: false, error: keyError(err) };
  }
}

const settingsInput = z
  .object({
    model: modelSchema.optional(),
    enabled: z.boolean().optional(),
    fallbackToSite: z.boolean().optional(),
  })
  .strict();

/** Changes the model or a switch ("Use my key", "Use the site AI when my key fails"). */
export async function updateUserKeyAction(input: { model?: string; enabled?: boolean; fallbackToSite?: boolean }): Promise<KeyActionResult> {
  const user = await requireUser();
  const parsed = settingsInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const patch = parsed.data;

  if (patch.model !== undefined) {
    if (!(await featureOn())) return { ok: false, error: OFF };
    if (!allowTest(user.id)) return { ok: false, error: TOO_MANY };
    try {
      const models = await listUserKeyModels(user.id);
      if (!models) return { ok: false, error: "Your saved key can't be read any more. Please add it again." };
      if (!models.some((m) => m.id === patch.model)) return { ok: false, error: "Your key can't use that model." };
    } catch (err) {
      return { ok: false, error: keyError(err) };
    }
  }

  if (!(await updateUserKeySettings(user.id, patch))) return { ok: false, error: "You don't have a saved key." };
  revalidatePath("/account");
  if (patch.model !== undefined) return { ok: true, message: `Model changed to ${patch.model}.` };
  if (patch.enabled !== undefined) return { ok: true, message: patch.enabled ? "AI now uses your key." : "AI now uses the site AI (with its daily limit)." };
  return { ok: true, message: patch.fallbackToSite ? "The site AI will be used when your key fails." : "The site AI won't be used when your key fails." };
}

/** Deletes the saved key. AI goes back to the site AI with its daily limits. */
export async function removeUserKeyAction(): Promise<void> {
  const user = await requireUser();
  await removeUserKey(user.id);
  revalidatePath("/account");
}
