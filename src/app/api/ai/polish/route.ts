import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { analyzeMessage } from "@/lib/analyzer";
import { getCurrentUser } from "@/lib/auth";
import { getPolicyConfig } from "@/lib/data";
import { getAiEnv, getAiSettings } from "@/lib/ai/config";
import { AI_MAX_MESSAGE } from "@/lib/ai/constants";
import { checkAndCount, refundUse } from "@/lib/ai/limits";
import { buildPolishPrompt } from "@/lib/ai/prompts";
import { aiErrorResponse, fail, generateChecked, limitResponse, parseBody, type CheckedAnswer } from "@/lib/ai/run";
import { usageColumns } from "@/lib/ai/usage";

/** Up to two AI calls of at most 30 seconds each. */
export const maxDuration = 60;

/** Low, so the polish stays close to the user's meaning. */
const TEMPERATURE = 0.3;
/** A polished message is about as long as the original (max ~4000 characters ≈ 1,000 tokens). */
const MAX_OUTPUT_TOKENS = 2048;

const bodySchema = z.object({
  message: z
    .string({ required_error: "Type a message first." })
    .trim()
    .min(1, "Type a message first.")
    .max(AI_MAX_MESSAGE, `Your message is too long for AI. The limit is ${AI_MAX_MESSAGE.toLocaleString("en-US")} characters.`),
  /** The user's own blocked words (saved in their browser), so the polished text avoids them too. */
  customWords: z.array(z.string().trim().min(1).max(60)).max(100).default([]),
});

/**
 * POST /api/ai/polish
 * Body: { message: string, customWords?: string[] }
 * "Polish with AI": rewrites rough English as a clear, natural, professional message with the
 * same meaning, and removes Fiverr policy problems. Works on any message, with or without
 * issues. Requires sign-in; counts as 1 AI use.
 * Returns { id, text, notes, issuesLeft, remaining }.
 */
export async function POST(req: Request) {
  /** Set once a use is counted, so any later failure gives it back. */
  let counted: { userId: number; day: string } | null = null;
  try {
    const user = await getCurrentUser();
    if (!user) return fail(401, "unauthorized", "Sign in to use AI.");

    const parsed = await parseBody(req, bodySchema);
    if (!parsed.ok) return parsed.response;
    const { message, customWords } = parsed.data;

    const env = getAiEnv();
    if (!env) return fail(403, "disabled", "AI is not available right now.");
    const [settings, policy] = await Promise.all([getAiSettings(), getPolicyConfig()]);
    if (!settings.enabled) return fail(403, "disabled", "AI is turned off right now.");

    const issues = analyzeMessage(message, customWords, policy).findings;

    const limit = await checkAndCount(user, settings);
    if (!limit.ok) return limitResponse(limit.reason, "AI uses");
    counted = { userId: user.id, day: limit.day };

    let best: CheckedAnswer;
    try {
      const prompt = await buildPolishPrompt(message, issues, { policy, settings });
      best = await generateChecked(prompt, {
        policy,
        customWords,
        label: "polish",
        temperature: TEMPERATURE,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      });
    } catch (err) {
      await refundUse(user.id, limit.day).catch(() => {});
      counted = null;
      return aiErrorResponse("polish", err);
    }

    const db = await getDb();
    const [log] = await db
      .insert(schema.aiLogs)
      .values({
        userId: user.id,
        kind: "polish",
        input: message,
        context: {
          issues: issues.map((f) => ({ ruleId: f.ruleId, severity: f.severity, match: f.match })),
          retried: best.retried,
          provider: env.provider,
          model: env.model,
        },
        output: best.text,
        passedCheck: best.serious.length === 0,
        ...usageColumns(best.usage),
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
    console.error("POST /api/ai/polish failed:", err instanceof Error ? err.message : err);
    if (counted) await refundUse(counted.userId, counted.day).catch(() => {});
    return fail(500, "server_error", "Something went wrong. Please try again.");
  }
}
