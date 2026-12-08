"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { analyzeMessage } from "@/lib/analyzer";
import { requireAdmin } from "@/lib/auth";
import { getPolicyConfig } from "@/lib/data";
import type { KeySource } from "@/db/schema";
import { withAi } from "@/lib/ai/access";
import { DEFAULT_STYLE_GUIDE, getAiSettings, getSiteCredentials, isOldDefaultStyleGuide, type AiSettings } from "@/lib/ai/config";
import { AI_MAX_MESSAGE, AI_SETTINGS_LIMITS } from "@/lib/ai/constants";
import { checkAndCount, refundUse } from "@/lib/ai/limits";
import { buildTemplatePrompt } from "@/lib/ai/prompts";
import { AiError, generate } from "@/lib/ai/provider";
import { aiErrorInfo, generateChecked, normalize, parseJsonAnswer } from "@/lib/ai/run";
import { usageColumns } from "@/lib/ai/usage";
import { CATEGORY_INFO, type Category } from "@/lib/rules";
import { VARIABLES, fillTemplate } from "@/lib/templates";
import { firstError, refreshSite, str, type FormState } from "./action-utils";
import { TAG } from "@/lib/cache-tags";

/** Admin server actions for the AI pages (/admin/ai/...) and the template writer. */

/** Re-renders the admin pages; pass TAG.ai when the "ai" settings changed (they are cached). */
function refreshAiPages(tag?: typeof TAG.ai) {
  if (tag) revalidateTag(tag);
  revalidatePath("/admin", "layout");
}

const serious = (text: string, policy: Awaited<ReturnType<typeof getPolicyConfig>>) =>
  analyzeMessage(text, [], policy).findings.filter((f) => f.severity !== "low");

const listMatches = (findings: { match: string }[]) =>
  [...new Set(findings.map((f) => `“${f.match}”`))].slice(0, 4).join(", ");

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

const L = AI_SETTINGS_LIMITS;
const whole = (label: string, { min, max }: { min: number; max: number }) =>
  z.coerce
    .number({ invalid_type_error: `${label} must be a number.` })
    .int(`${label} must be a whole number.`)
    .min(min, `${label} must be at least ${min}.`)
    .max(max, `${label} can be at most ${max.toLocaleString("en-US")}.`);

const aiSettingsFormSchema = z.object({
  enabled: z.boolean(),
  perUserDailyLimit: whole("Uses per user per day", L.perUserDailyLimit),
  siteDailyLimit: whole("Uses for the whole site per day", L.siteDailyLimit),
  maxExamples: whole("Examples per prompt", L.maxExamples),
  styleGuide: z.string().max(L.styleGuide.max, `The style guide can be at most ${L.styleGuide.max.toLocaleString("en-US")} characters.`),
  logRetentionDays: whole("Days to keep unreviewed logs", L.logRetentionDays),
  allowUserKeys: z.boolean(),
  requireUserKeys: z.boolean(),
  userKeySafetyCap: whole("Safety cap for own keys", L.userKeySafetyCap),
});

export async function saveAiSettings(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = aiSettingsFormSchema.safeParse({
    enabled: fd.get("enabled") === "on",
    perUserDailyLimit: str(fd, "perUserDailyLimit"),
    siteDailyLimit: str(fd, "siteDailyLimit"),
    maxExamples: str(fd, "maxExamples"),
    styleGuide: String(fd.get("styleGuide") ?? "").replace(/\r\n/g, "\n").trim(),
    logRetentionDays: str(fd, "logRetentionDays"),
    allowUserKeys: fd.get("allowUserKeys") === "on",
    requireUserKeys: fd.get("allowUserKeys") === "on" && fd.get("requireUserKeys") === "on",
    userKeySafetyCap: str(fd, "userKeySafetyCap"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  // Keep the settings this form doesn't show (the free-tier limits on the usage page).
  const value: AiSettings = { ...(await getAiSettings()), ...parsed.data };
  const db = await getDb();
  await db
    .insert(schema.settings)
    .values({ key: "ai", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  // The AI buttons on the public pages appear or disappear with "enabled".
  refreshSite(TAG.ai);
  return { ok: value.enabled ? "AI settings saved. AI is on." : "AI settings saved. AI is off: the AI buttons are hidden on the site." };
}

/**
 * Replaces the saved style guide with the current default, but only when it is still
 * an unedited earlier default (checked again here, so the admin's own edits are never lost).
 */
export async function updateStyleGuideToDefault(): Promise<FormState> {
  await requireAdmin();
  const current = await getAiSettings();
  if (!isOldDefaultStyleGuide(current.styleGuide)) {
    return { error: "Your style guide has your own edits, so it wasn't changed." };
  }
  const value: AiSettings = { ...current, styleGuide: DEFAULT_STYLE_GUIDE };
  const db = await getDb();
  await db
    .insert(schema.settings)
    .values({ key: "ai", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  refreshAiPages(TAG.ai);
  return { ok: "Style guide updated to the new default." };
}

const quotaFormSchema = z.object({
  freeRpm: whole("Requests per minute", L.freeRpm),
  freeRpd: whole("Requests per day", L.freeRpd),
  freeTpm: whole("Tokens per minute", L.freeTpm),
});

/** Saves the provider's free-tier limits (used by the AI usage page for its 80% warnings). */
export async function saveAiQuota(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = quotaFormSchema.safeParse({
    freeRpm: str(fd, "freeRpm"),
    freeRpd: str(fd, "freeRpd"),
    freeTpm: str(fd, "freeTpm"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const value: AiSettings = { ...(await getAiSettings()), ...parsed.data };
  const db = await getDb();
  await db
    .insert(schema.settings)
    .values({ key: "ai", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
  refreshAiPages(TAG.ai);
  return { ok: "Free-tier limits saved." };
}

export type TestResult = { ok: true; ms: number; model: string } | { ok: false; error: string };

/** Sends a tiny prompt with the SITE key. Counts toward the site-wide daily cap (not the admin's own). */
export async function testAiConnection(): Promise<TestResult> {
  const admin = await requireAdmin();
  const env = getSiteCredentials();
  if (!env) return { ok: false, error: "AI_API_KEY is not set (or the AI env vars are incomplete), so there is nothing to test." };

  const limit = await checkAndCount(admin, await getAiSettings());
  if (!limit.ok) return { ok: false, error: "The site-wide daily AI limit is reached, so the test wasn't sent. Raise the limit or try tomorrow." };

  const started = Date.now();
  try {
    await generate(env, {
      system: "You are a connection test. Answer with the single word OK.",
      prompt: "Say OK.",
      maxOutputTokens: 16,
      temperature: 0,
      timeoutMs: 20_000,
      kind: "test",
    });
    return { ok: true, ms: Date.now() - started, model: env.model };
  } catch (err) {
    await refundUse(admin.id, limit.day).catch(() => {});
    const { error } = aiErrorInfo("test", err);
    // Admins see the provider's reason too (it never contains the key; see provider.ts).
    const detail = err instanceof AiError && err.code === "provider_error" ? ` Details: ${err.message}` : "";
    return { ok: false, error: `${error}${detail}` };
  }
}

/* ------------------------------------------------------------------ */
/* AI log review                                                       */
/* ------------------------------------------------------------------ */

const reviewSchema = z.object({
  id: z.coerce.number().int().positive(),
  decision: z.enum(["approve", "correct", "reject"], { message: "Choose Approve, Edit & approve or Reject." }),
  corrected: z.string().max(8000, "The corrected text is too long."),
});

export async function reviewLog(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = reviewSchema.safeParse({
    id: str(fd, "id"),
    decision: str(fd, "decision"),
    corrected: String(fd.get("corrected") ?? "").replace(/\r\n/g, "\n").trim(),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { id, decision } = parsed.data;

  const db = await getDb();
  const [log] = await db.select().from(schema.aiLogs).where(eq(schema.aiLogs.id, id));
  if (!log) return { error: "This entry doesn't exist anymore." };

  if (decision === "reject") {
    await db.update(schema.aiLogs).set({ status: "rejected" }).where(eq(schema.aiLogs.id, id));
    refreshAiPages();
    return { ok: "Rejected. It won't be used as an example or for training." };
  }

  // A polish log's input is often just rough English. Its training label comes from our rules:
  // risky when they find high or medium issues in it, otherwise safe.
  const label =
    log.kind === "polish" ? (serious(log.input, await getPolicyConfig()).length ? ("risky" as const) : ("safe" as const)) : log.label;

  if (decision === "approve") {
    if (log.kind !== "example" && !log.passedCheck && log.corrected === null) {
      return { error: "This answer didn't pass the policy check. Use “Edit & approve” to fix it first." };
    }
    await db.update(schema.aiLogs).set({ status: "approved", label }).where(eq(schema.aiLogs.id, id));
    refreshAiPages();
    return { ok: "Approved. It is now an example for the AI and part of the training file." };
  }

  // Edit & approve: the corrected text must pass our own check, so examples are always safe.
  const text = parsed.data.corrected;
  if (!text) return { error: "The corrected text is empty." };
  const left = serious(text, await getPolicyConfig());
  if (left.length) return { error: `The corrected text still has policy issues: ${listMatches(left)}. Fix them before approving.` };
  const corrected = text === log.output.trim() ? null : text;
  if (corrected === null && log.kind !== "example" && !log.passedCheck) {
    return { error: "This answer didn't pass the policy check. Change the text before approving." };
  }
  await db.update(schema.aiLogs).set({ status: "approved", corrected, label }).where(eq(schema.aiLogs.id, id));
  refreshAiPages();
  return { ok: corrected ? "Saved your corrected version and approved it." : "Approved (the text was unchanged)." };
}

export async function deleteLog(fd: FormData) {
  await requireAdmin();
  const id = z.coerce.number().int().positive().safeParse(str(fd, "id"));
  if (!id.success) return;
  const db = await getDb();
  await db.delete(schema.aiLogs).where(eq(schema.aiLogs.id, id.data));
  refreshAiPages();
  redirect(str(fd, "back") === "examples" ? "/admin/ai/examples?deleted=1" : "/admin/ai/logs?deleted=1");
}

/* ------------------------------------------------------------------ */
/* Manual examples                                                     */
/* ------------------------------------------------------------------ */

const exampleSchema = z
  .object({
    text: z
      .string()
      .min(1, "Add the message text.")
      .max(AI_MAX_MESSAGE, `The message can be at most ${AI_MAX_MESSAGE.toLocaleString("en-US")} characters.`),
    label: z.enum(["safe", "risky"], { message: "Choose Safe or Risky." }),
    category: z.string(),
    safeVersion: z.string().max(AI_MAX_MESSAGE, `The safe version can be at most ${AI_MAX_MESSAGE.toLocaleString("en-US")} characters.`),
  })
  .superRefine((v, ctx) => {
    if (v.label === "risky" && !(v.category in CATEGORY_INFO)) {
      ctx.addIssue({ code: "custom", path: ["category"], message: "Choose what makes the message risky." });
    }
  });

export async function addExample(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const clean = (key: string) => String(fd.get(key) ?? "").replace(/\r\n/g, "\n").trim();
  const parsed = exampleSchema.safeParse({
    text: clean("text"),
    label: str(fd, "label"),
    category: str(fd, "category"),
    safeVersion: clean("safeVersion"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const { text, label } = parsed.data;
  const category = label === "risky" ? (parsed.data.category as Category) : null;
  const safeVersion = label === "risky" ? parsed.data.safeVersion : "";

  const policy = await getPolicyConfig();
  if (safeVersion) {
    const left = serious(safeVersion, policy);
    if (left.length) return { error: `The safe version still has policy issues: ${listMatches(left)}. Fix them first.` };
  }

  const db = await getDb();
  await db.insert(schema.aiLogs).values({
    userId: admin.id,
    kind: "example",
    input: text,
    context: category ? { category } : {},
    output: safeVersion,
    passedCheck: true,
    status: "approved",
    label,
  });
  refreshAiPages();

  // Tell the admin whether this teaches something the rules don't know yet.
  const flagged = serious(text, policy).length > 0;
  const note =
    label === "risky"
      ? flagged
        ? "Our rules already flag this message too."
        : "Our rules miss this message, so it's a useful example."
      : flagged
        ? "Our rules flag this message, so it's a useful “false alarm” example."
        : "Our rules agree it's safe.";
  return { ok: `Example saved. ${note}` };
}

/* ------------------------------------------------------------------ */
/* Template writer                                                     */
/* ------------------------------------------------------------------ */

const draftSchema = z.object({
  description: z
    .string()
    .trim()
    .min(8, "Describe the template in a few words first.")
    .max(500, "Keep the description under 500 characters."),
  categoryId: z.string().min(1, "Choose a category."),
});

export type DraftResult =
  | { ok: true; title: string; description: string; body: string; notes: string; issuesLeft: number; keySource: KeySource; fellBack: boolean }
  | { ok: false; error: string };

const templateAnswer = z.object({
  title: z.string().trim().max(120).catch(""),
  description: z.string().trim().max(200).catch(""),
  body: z.string().trim().min(1),
  notes: z.string().trim().max(300).catch(""),
});

type TemplateDraft = { text: string; notes: string; title: string; description: string };

function parseTemplateAnswer(raw: string): TemplateDraft {
  const parsed = parseJsonAnswer(raw, templateAnswer);
  const body = normalize(parsed?.body ?? raw);
  return {
    // Templates start with "Hi there," (CLAUDE.md); replace another greeting line if the model wrote one.
    text: /^hi there,/i.test(body) ? body : `Hi there,\n\n${body.replace(/^(hi|hello|hey|dear)\b[^\n]*\n+/i, "")}`,
    notes: parsed?.notes ?? "",
    title: parsed?.title ?? "",
    description: parsed?.description ?? "",
  };
}

const EXAMPLE_VALUES = Object.fromEntries(Object.entries(VARIABLES).map(([k, v]) => [k, v.example]));

/** Drafts a template with AI. Nothing is saved as a template: the editor fills its fields. */
export async function draftTemplate(input: { description: string; categoryId: string }): Promise<DraftResult> {
  const admin = await requireAdmin();
  const parsed = draftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  const { description, categoryId } = parsed.data;

  const db = await getDb();
  const [[category], settings, policy] = await Promise.all([
    db.select().from(schema.categories).where(eq(schema.categories.id, categoryId)),
    getAiSettings(),
    getPolicyConfig(),
  ]);
  if (!category) return { ok: false, error: "Choose a category." };
  if (!settings.enabled) return { ok: false, error: "AI is turned off. Turn it on in AI settings first." };

  // The admin's own key when they saved one, otherwise the site key (see withAi).
  const result = await withAi(admin, settings, "template", "AI uses", async (creds) => {
    const prompt = await buildTemplatePrompt(description, category, { policy, settings });
    const best = await generateChecked(prompt, {
      creds,
      policy,
      label: "template",
      temperature: 0.6,
      maxOutputTokens: 900,
      parse: parseTemplateAnswer,
      // Check the template the way the editor does: with example values in the blanks.
      checkText: (d) => fillTemplate(d.text, EXAMPLE_VALUES),
    });
    return { best, provider: creds.provider, model: creds.model };
  }).catch((err: unknown) => {
    console.error("draftTemplate failed:", err instanceof Error ? err.message : err);
    return null;
  });
  if (!result) return { ok: false, error: "Something went wrong. Please try again." };
  if (!result.ok) return { ok: false, error: result.error };
  const { best, provider, model } = result.value;

  await db.insert(schema.aiLogs).values({
    userId: admin.id,
    kind: "template",
    input: description,
    context: {
      categoryId,
      title: best.title,
      description: best.description,
      retried: best.retried,
      provider,
      model,
      ...(result.fellBack ? { fellBack: true } : {}),
    },
    output: best.text,
    passedCheck: best.serious.length === 0,
    keySource: result.keySource,
    ...usageColumns(best.usage),
  });
  refreshAiPages();
  return {
    ok: true,
    title: best.title,
    description: best.description,
    body: best.text,
    notes: best.notes,
    issuesLeft: best.serious.length,
    keySource: result.keySource,
    fellBack: result.fellBack,
  };
}
