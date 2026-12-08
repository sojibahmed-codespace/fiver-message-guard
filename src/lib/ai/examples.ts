import "server-only";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

/**
 * Few-shot examples for "Polish with AI": the owner's before/after pairs in
 * data/ai/polish-examples.jsonl, plus approved examples from the database.
 * The 3 examples most similar to the message (simple word overlap) go into the prompt.
 */

export interface PolishExample {
  input: string;
  output: string;
}

const EXAMPLES_FILE = path.join(process.cwd(), "data", "ai", "polish-examples.jsonl");

const lineSchema = z.object({
  category: z.string().optional(),
  input: z.string().trim().min(1),
  output: z.string().trim().min(1),
});

/** The parsed file and the modification time it was read at, so an edited file is read again. */
let cache: { mtimeMs: number; examples: PolishExample[] } | null = null;

/**
 * The examples from the JSONL file. Read again whenever the file changes (one cheap
 * stat per request), so edits apply without a restart. Bad lines are skipped; a missing file gives none.
 */
export function getFileExamples(): PolishExample[] {
  let mtimeMs = -1;
  try {
    mtimeMs = statSync(EXAMPLES_FILE).mtimeMs;
  } catch {
    // Missing file: the read below logs it.
  }
  if (cache && cache.mtimeMs === mtimeMs) return cache.examples;
  let examples: PolishExample[];
  try {
    const lines = readFileSync(EXAMPLES_FILE, "utf8").split(/\r?\n/);
    examples = lines.flatMap((line) => {
      if (!line.trim()) return [];
      try {
        const r = lineSchema.safeParse(JSON.parse(line));
        return r.success ? [{ input: r.data.input, output: r.data.output }] : [];
      } catch {
        return [];
      }
    });
  } catch (err) {
    console.error("Could not read the polish examples:", err instanceof Error ? err.message : err);
    examples = [];
  }
  cache = { mtimeMs, examples };
  return examples;
}

const STOPWORDS = new Set(
  "a an and are as at be but by can do for from have i if in is it its me my of on or so that the this to was we will with you your our us i'm i've i'll it's".split(" "),
);

function wordSet(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z][a-z']+/g) ?? [];
  return new Set(words.filter((w) => !STOPWORDS.has(w)));
}

/** Share of words the two texts have in common (Jaccard index), 0–1. */
function overlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let common = 0;
  for (const w of a) if (b.has(w)) common++;
  return common / (a.size + b.size - common);
}

/** Approved examples from the database win when the scores are this close. */
const DB_BONUS = 0.05;

const DONE_VERBS =
  "done|did|complete|completed|add|added|update|updated|fix|fixed|create|created|change|changed|set ?up|built|build|connect|connected|make|made|remove|removed|replace|replaced|upload|uploaded|install|installed|design|designed|edit|edited|move|moved|adjust|adjusted|link|linked";

/** "I have done ...", "i've updated ...", "I fixed ...": one completed task. */
const DONE_TASK = new RegExp(
  String.raw`\bi\s*(?:have|'ve|’ve|ve)\s+(?:also\s+|already\s+|now\s+)?(?:${DONE_VERBS})\b|\bi\s+(?:did|completed|added|updated|fixed|created|changed|built|connected|made|removed|replaced|uploaded|installed|designed|edited|moved|adjusted|linked)\b`,
  "gi",
);

/** A message that reports several completed tasks: two or more "I have done ..." parts. */
export function isTaskList(message: string): boolean {
  return (message.match(DONE_TASK)?.length ?? 0) >= 2;
}

/** An example whose answer is a numbered list of "I've ..." points (the message-rules format). */
function isTaskListAnswer(output: string): boolean {
  return (output.match(/^\s*\d+[.)]\s+I['’]ve\b/gim)?.length ?? 0) >= 2;
}

/** Larger than any word-overlap score, so a task list always gets a list-format example. */
const LIST_FORMAT_BONUS = 1;

/**
 * The `n` examples most similar to the message, from the file and from approved
 * database examples. Ties go to the database (the admin's own corrections).
 * A message listing several completed tasks always gets the "I've ..." list examples first.
 */
export function pickExamples(message: string, n: number, dbExamples: PolishExample[] = []): PolishExample[] {
  if (n <= 0) return [];
  const words = wordSet(message);
  const taskList = isTaskList(message);
  const score = (e: PolishExample) =>
    overlap(words, wordSet(e.input)) + (taskList && isTaskListAnswer(e.output) ? LIST_FORMAT_BONUS : 0);
  const scored = [
    ...dbExamples.map((e) => ({ e, score: score(e) + DB_BONUS })),
    ...getFileExamples().map((e) => ({ e, score: score(e) })),
  ];
  const seen = new Set<string>();
  return scored
    .sort((a, b) => b.score - a.score)
    .filter(({ e }) => {
      const key = e.input.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, n)
    .map(({ e }) => e);
}
