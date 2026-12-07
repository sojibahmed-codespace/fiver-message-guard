import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { analyzeMessage } from "@/lib/analyzer";
import { getCurrentUser } from "@/lib/auth";
import { getPolicyConfig } from "@/lib/data";
import { getAiEnv, getAiSettings } from "@/lib/ai/config";
import { AI_MAX_MESSAGE } from "@/lib/ai/constants";
import { checkAndCount, refundUse } from "@/lib/ai/limits";
import { buildFixPrompt } from "@/lib/ai/prompts";
import { aiErrorResponse, fail, generateChecked, limitResponse, parseBody, type CheckedAnswer } from "@/lib/ai/run";

/** Up to two AI calls of at most 30 seconds each. */
export const maxDuration = 60;

const bodySchema = z.object({
  message: z
    .string({ required_error: "Type a message first." })
    .trim()
    .min(1, "Type a message first.")
    .max(AI_MAX_MESSAGE, `Your message is too long for AI. The limit is ${AI_MAX_MESSAGE.toLocaleString("en-US")} characters.`),
  /** The user's own blocked words (saved in their browser), so the rewrite avoids them too. */
  customWords: z.array(z.string().trim().min(1).max(60)).max(100).default([]),
});

/**
 * POST /api/ai/fix
 * Body: { message: string, customWords?: string[] }
 * Rewrites a message so it follows Fiverr's rules. Requires sign-in.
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
    if (!issues.length) return fail(422, "no_issues", "This message has no policy issues to fix.");

    const limit = await checkAndCount(user, settings);
    if (!limit.ok) return limitResponse(limit.reason, "AI fixes");
    counted = { userId: user.id, day: limit.day };

    let best: CheckedAnswer;
    try {
      const prompt = await buildFixPrompt(message, issues, { policy, settings });
      best = await generateChecked(prompt, { policy, customWords, label: "fix" });
    } catch (err) {
      await refundUse(user.id, limit.day).catch(() => {});
      counted = null;
      return aiErrorResponse("fix", err);
    }

    const db = await getDb();
    const [log] = await db
      .insert(schema.aiLogs)
      .values({
        userId: user.id,
        kind: "fix",
        input: message,
        context: {
          issues: issues.map((f) => ({ ruleId: f.ruleId, severity: f.severity, match: f.match })),
          retried: best.retried,
          provider: env.provider,
          model: env.model,
        },
        output: best.text,
        passedCheck: best.serious.length === 0,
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
    console.error("POST /api/ai/fix failed:", err instanceof Error ? err.message : err);
    if (counted) await refundUse(counted.userId, counted.day).catch(() => {});
    return fail(500, "server_error", "Something went wrong. Please try again.");
  }
}
