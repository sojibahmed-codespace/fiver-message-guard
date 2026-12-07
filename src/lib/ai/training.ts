import "server-only";
import { and, eq, gt, isNotNull, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { AiLabel } from "@/db/schema";
import { analyzeMessage, type PolicyConfig } from "@/lib/analyzer";
import { SEVERITY_RANK } from "@/lib/rules";

/**
 * Approved AI log entries and manual examples as learning data: few-shot examples for the
 * prompts (prompts.ts) and the training file for Phase 4 (/admin/ai/export).
 */

/** Phase 4 needs about this many training lines. */
export const TRAINING_GOAL = 500;

const l = schema.aiLogs;

/**
 * The entry's final text passed our policy check. An admin's correction can only be saved
 * when it passes (see ai-actions.ts), so a corrected entry counts as passing.
 */
export const finalTextPasses = or(eq(l.passedCheck, true), isNotNull(l.corrected))!;

/** The text an entry teaches: the admin's correction wins over the AI output. */
export const finalText = sql<string>`coalesce(${l.corrected}, ${l.output})`;

const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi;

/**
 * Replaces email addresses with a dummy one. Keeps the shape (a risky message still looks
 * risky) without passing a real person's address to the AI or into the training file.
 */
export function redactEmails(text: string): string {
  return text.replace(EMAIL_RE, (m) => (/@example\.com$/i.test(m) ? m : "name@example.com"));
}

export interface TrainingLine {
  text: string;
  label: AiLabel;
  category: string | null;
  source: "polish" | "reply" | "example";
}

/** The category of the most serious finding, or null when our rules find nothing. */
function topCategory(text: string, policy: PolicyConfig): string | null {
  const findings = analyzeMessage(text, [], policy).findings;
  if (!findings.length) return null;
  return findings.reduce((a, b) => (SEVERITY_RANK[b.severity] > SEVERITY_RANK[a.severity] ? b : a)).category;
}

const BATCH = 500;

/**
 * Every training line, in batches (keyset pagination by id), without duplicate texts.
 *  - approved polish logs: the input with its label (set on approval from our rules; category
 *    from our rules when risky) and the final text as "safe"
 *  - approved reply logs: the final text as "safe"
 *  - manual examples: the message with its own label and category, and its safe version as "safe"
 * No user ids or emails: only the message texts, with email addresses replaced.
 */
export async function* trainingLines(policy: PolicyConfig): AsyncGenerator<TrainingLine> {
  const db = await getDb();
  const seen = new Set<string>();
  const once = (line: TrainingLine): TrainingLine | null => {
    const text = redactEmails(line.text.replace(/\r\n?/g, "\n").trim());
    if (!text) return null;
    const key = text.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) return null;
    seen.add(key);
    return { ...line, text };
  };

  let lastId = 0;
  for (;;) {
    const rows = await db
      .select({
        id: l.id,
        kind: l.kind,
        input: l.input,
        output: l.output,
        corrected: l.corrected,
        passedCheck: l.passedCheck,
        label: l.label,
        category: sql<string | null>`${l.context}->>'category'`,
      })
      .from(l)
      .where(and(eq(l.status, "approved"), sql`${l.kind} in ('polish', 'reply', 'example')`, gt(l.id, lastId)))
      .orderBy(l.id)
      .limit(BATCH);
    if (!rows.length) return;
    lastId = rows[rows.length - 1].id;

    for (const r of rows) {
      const out: (TrainingLine | null)[] = [];
      const final = r.corrected ?? r.output;
      const finalOk = r.passedCheck || r.corrected !== null;
      if (r.kind === "polish") {
        // Entries approved before labels existed get theirs from our rules now.
        const category = topCategory(r.input, policy);
        const label = r.label ?? (category ? "risky" : "safe");
        out.push(once({ text: r.input, label, category: label === "risky" ? category : null, source: "polish" }));
        if (finalOk) out.push(once({ text: final, label: "safe", category: null, source: "polish" }));
      } else if (r.kind === "reply") {
        if (finalOk) out.push(once({ text: final, label: "safe", category: null, source: "reply" }));
      } else if (r.label) {
        out.push(once({ text: r.input, label: r.label, category: r.label === "risky" ? r.category : null, source: "example" }));
        if (r.output.trim()) out.push(once({ text: r.output, label: "safe", category: null, source: "example" }));
      }
      for (const line of out) if (line) yield line;
    }
  }
}

export interface TrainingCounts {
  /** Approved log entries plus manual examples. */
  examples: number;
  safe: number;
  risky: number;
  /** Training lines (safe + risky), before duplicates are removed. */
  lines: number;
}

/** Counts for the Examples page and the dashboard, in one SQL query (no rows loaded). */
export async function getTrainingCounts(): Promise<TrainingCounts> {
  const db = await getDb();
  const finalOk = sql`(${l.passedCheck} or ${l.corrected} is not null)`;
  const [r] = await db
    .select({
      examples: sql<number>`count(*)`,
      // Each approved polish log gives its input (with its label) plus the polished text (safe).
      risky: sql<number>`count(*) filter (where ${l.kind} in ('polish', 'example') and ${l.label} = 'risky')`,
      safe: sql<number>`count(*) filter (where ${l.kind} in ('polish', 'reply') and ${finalOk})
        + count(*) filter (where ${l.kind} in ('polish', 'example') and ${l.label} = 'safe')
        + count(*) filter (where ${l.kind} = 'example' and ${l.label} = 'risky' and ${l.output} <> '')`,
    })
    .from(l)
    .where(eq(l.status, "approved"));
  const safe = Number(r?.safe ?? 0);
  const risky = Number(r?.risky ?? 0);
  return { examples: Number(r?.examples ?? 0), safe, risky, lines: safe + risky };
}
