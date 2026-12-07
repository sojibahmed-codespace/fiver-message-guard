import "server-only";
import { readFileSync } from "node:fs";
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

let cache: PolishExample[] | null = null;

/** The examples from the JSONL file, read once. Bad lines are skipped; a missing file gives none. */
export function getFileExamples(): PolishExample[] {
  if (cache) return cache;
  try {
    const lines = readFileSync(EXAMPLES_FILE, "utf8").split(/\r?\n/);
    cache = lines.flatMap((line) => {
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
    cache = [];
  }
  return cache;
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

/**
 * The `n` examples most similar to the message, from the file and from approved
 * database examples. Ties go to the database (the admin's own corrections).
 */
export function pickExamples(message: string, n: number, dbExamples: PolishExample[] = []): PolishExample[] {
  if (n <= 0) return [];
  const words = wordSet(message);
  const scored = [
    ...dbExamples.map((e) => ({ e, score: overlap(words, wordSet(e.input)) + DB_BONUS })),
    ...getFileExamples().map((e) => ({ e, score: overlap(words, wordSet(e.input)) })),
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
