import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { analyzeMessage } from "@/lib/analyzer";
import { getCurrentUser } from "@/lib/auth";
import { getPolicyConfig } from "@/lib/data";
import { withAi } from "@/lib/ai/access";
import { getAiSettings } from "@/lib/ai/config";
import { AI_MAX_MESSAGE } from "@/lib/ai/constants";
import { buildPolishPrompt } from "@/lib/ai/prompts";
import { fail, generateChecked, parseBody } from "@/lib/ai/run";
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
 * issues. Requires sign-in. Uses the user's own key when they saved one (no daily limit,
 * only the safety cap); otherwise the site AI (counts as 1 AI use).
 * Returns { id, text, notes, issuesLeft, remaining, keySource, fellBack }.
 */
export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail(401, "unauthorized", "Sign in to use AI.");

    const parsed = await parseBody(req, bodySchema);
    if (!parsed.ok) return parsed.response;
    const { message, customWords } = parsed.data;

    const [settings, policy] = await Promise.all([getAiSettings(), getPolicyConfig()]);
    const issues = analyzeMessage(message, customWords, policy).findings;

    const result = await withAi(user, settings, "polish", "AI uses", async (creds) => {
      const prompt = await buildPolishPrompt(message, issues, { policy, settings });
      const best = await generateChecked(prompt, {
        creds,
        policy,
        customWords,
        label: "polish",
        temperature: TEMPERATURE,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      });
      return { best, provider: creds.provider, model: creds.model };
    });
    if (!result.ok) return fail(result.status, result.code, result.error, result.extra);
    const { best, provider, model } = result.value;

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
          provider,
          model,
          ...(result.fellBack ? { fellBack: true } : {}),
        },
        output: best.text,
        passedCheck: best.serious.length === 0,
        keySource: result.keySource,
        ...usageColumns(best.usage),
      })
      .returning({ id: schema.aiLogs.id });

    return NextResponse.json({
      id: log.id,
      text: best.text,
      notes: best.notes,
      issuesLeft: best.serious.length,
      remaining: result.remaining,
      keySource: result.keySource,
      fellBack: result.fellBack,
    });
  } catch (err) {
    console.error("POST /api/ai/polish failed:", err instanceof Error ? err.message : err);
    return fail(500, "server_error", "Something went wrong. Please try again.");
  }
}
