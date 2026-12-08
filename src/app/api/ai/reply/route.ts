import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { analyzeMessage } from "@/lib/analyzer";
import { getCurrentUser } from "@/lib/auth";
import { getPolicyConfig } from "@/lib/data";
import { withAi } from "@/lib/ai/access";
import { buyerWarning } from "@/lib/ai/buyer-warning";
import { getAiSettings } from "@/lib/ai/config";
import { AI_MAX_DETAILS, AI_MAX_MESSAGE, REPLY_INTENT_IDS, REPLY_LENGTH_IDS, REPLY_TONE_IDS } from "@/lib/ai/constants";
import { buildReplyPrompt } from "@/lib/ai/prompts";
import { fail, generateChecked, parseBody } from "@/lib/ai/run";
import { usageColumns } from "@/lib/ai/usage";

/** Up to two AI calls of at most 30 seconds each. */
export const maxDuration = 60;

/** Replies are short; this keeps quota use low. */
const MAX_OUTPUT_TOKENS = 900;

const bodySchema = z.object({
  buyerMessage: z
    .string({ required_error: "Paste the buyer's message first." })
    .trim()
    .min(1, "Paste the buyer's message first.")
    .max(AI_MAX_MESSAGE, `The buyer's message is too long. The limit is ${AI_MAX_MESSAGE.toLocaleString("en-US")} characters.`),
  intent: z.enum(REPLY_INTENT_IDS),
  tone: z.enum(REPLY_TONE_IDS),
  length: z.enum(REPLY_LENGTH_IDS),
  details: z
    .string()
    .trim()
    .max(AI_MAX_DETAILS, `"Anything to include?" is too long. The limit is ${AI_MAX_DETAILS.toLocaleString("en-US")} characters.`)
    .default(""),
});

/**
 * POST /api/ai/reply
 * Body: { buyerMessage, intent, tone, length, details? }
 * Writes a policy-safe reply from the seller to a buyer. Requires sign-in. Uses the user's
 * own key when they saved one; otherwise the site AI (counts as 1 AI use).
 * Returns { id, text, notes, issuesLeft, buyerWarning, remaining, keySource, fellBack }.
 */
export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail(401, "unauthorized", "Sign in to use AI.");

    const parsed = await parseBody(req, bodySchema);
    if (!parsed.ok) return parsed.response;
    const input = parsed.data;

    const [settings, policy] = await Promise.all([getAiSettings(), getPolicyConfig()]);

    // The buyer's message never gets "fixed"; it only tells the seller (and the AI) what to watch out for.
    const buyerIssues = analyzeMessage(input.buyerMessage, [], policy).findings;
    const warning = buyerWarning(buyerIssues);

    const result = await withAi(user, settings, "reply", "AI uses", async (creds) => {
      const prompt = await buildReplyPrompt(input, buyerIssues, { policy, settings });
      const best = await generateChecked(prompt, { creds, policy, label: "reply", temperature: 0.5, maxOutputTokens: MAX_OUTPUT_TOKENS });
      return { best, templateIds: prompt.templateIds, provider: creds.provider, model: creds.model };
    });
    if (!result.ok) return fail(result.status, result.code, result.error, result.extra);
    const { best, templateIds, provider, model } = result.value;

    const db = await getDb();
    const [log] = await db
      .insert(schema.aiLogs)
      .values({
        userId: user.id,
        kind: "reply",
        input: input.buyerMessage,
        context: {
          intent: input.intent,
          tone: input.tone,
          length: input.length,
          details: input.details,
          buyerIssues: buyerIssues
            .filter((f) => f.severity !== "low")
            .map((f) => ({ ruleId: f.ruleId, severity: f.severity, match: f.match })),
          templates: templateIds,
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
      buyerWarning: warning,
      remaining: result.remaining,
      keySource: result.keySource,
      fellBack: result.fellBack,
    });
  } catch (err) {
    console.error("POST /api/ai/reply failed:", err instanceof Error ? err.message : err);
    return fail(500, "server_error", "Something went wrong. Please try again.");
  }
}
