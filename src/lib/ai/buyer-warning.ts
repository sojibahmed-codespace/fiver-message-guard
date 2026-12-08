import type { Finding } from "@/lib/analyzer";
import { SEVERITY_RANK, type Category } from "@/lib/rules";

/** What is going on, and what the seller should do, when the buyer's message breaks a rule. */
const ADVICE: Record<Category, [situation: string, advice: string]> = {
  offplatform: ["The buyer is asking to talk outside Fiverr", "Don't share contact details or agree to this."],
  contact: ["The buyer is sharing or asking for contact details", "Don't share yours; keep talking here on Fiverr."],
  payment: ["The buyer wants to pay outside Fiverr", "Don't agree to this; all payments must go through Fiverr."],
  review: ["The buyer mentions reviews or ratings", "Don't agree to any deal about reviews."],
  account: ["The buyer is asking for something against Fiverr's account rules", "Don't agree to this."],
  prohibited: ["The buyer is asking for a service Fiverr doesn't allow", "Politely say no to this part."],
  promise: ["The buyer is asking for a guarantee", "Don't promise results; explain what you'll deliver instead."],
  abuse: ["The buyer's message is rude or abusive", "Stay calm and polite, and report it to Fiverr if it goes on."],
  trigger: ["The buyer used words Fiverr's filter flags", "Don't repeat them in your reply."],
};

const MAX_LINES = 3;
const MAX_WORDS = 3;

/**
 * Short warnings for the seller about the buyer's message: one line per category with
 * high or medium issues, most serious first, at most 3 lines. Null when the message is fine.
 */
export function buyerWarning(findings: Finding[]): string[] | null {
  const groups = new Map<Category, { rank: number; words: string[] }>();
  for (const f of findings) {
    if (f.severity === "low") continue;
    const g = groups.get(f.category) ?? { rank: 0, words: [] };
    g.rank = Math.max(g.rank, SEVERITY_RANK[f.severity]);
    const word = f.match.replace(/\s+/g, " ").trim().slice(0, 40);
    if (word && !g.words.some((w) => w.toLowerCase() === word.toLowerCase())) g.words.push(word);
    groups.set(f.category, g);
  }
  if (!groups.size) return null;

  return [...groups.entries()]
    .sort((a, b) => b[1].rank - a[1].rank)
    .slice(0, MAX_LINES)
    .map(([category, g]) => {
      const [situation, advice] = ADVICE[category];
      const words = g.words.slice(0, MAX_WORDS).map((w) => `“${w}”`).join(", ");
      return `${situation}${words ? ` (${words})` : ""}. ${advice}`;
    });
}
