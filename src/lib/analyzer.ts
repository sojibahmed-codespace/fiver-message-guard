import {
  CATEGORY_INFO,
  RULES,
  SEVERITY_RANK,
  SEVERITY_WEIGHT,
  SPLIT_WORD_RULE_ID,
  type Category,
  type Rule,
  type Severity,
} from "./rules";

export interface Finding {
  ruleId: string;
  category: Category;
  categoryTitle: string;
  severity: Severity;
  label: string;
  match: string;
  start: number;
  end: number;
  reason: string;
  suggestion: string;
}

export type Verdict = "safe" | "caution" | "risky";

export interface AnalysisResult {
  verdict: Verdict;
  score: number; // 0 (clean) – 100 (very risky)
  findings: Finding[];
  counts: Record<Severity, number>;
  segments: Segment[];
}

export interface Segment {
  text: string;
  finding?: Finding;
}

/** Matches that are never a problem (Fiverr's own links, etc.). */
const ALLOWLIST = [/fiverr\.com/i, /^fiverr$/i];

function customRule(words: string[]): Rule | null {
  const clean = words.map((w) => w.trim()).filter(Boolean);
  if (!clean.length) return null;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return {
    id: "custom",
    category: "trigger",
    severity: "medium",
    label: "Custom blocked word",
    patterns: [new RegExp(`(?<![\\w])(?:${clean.map(esc).join("|")})(?![\\w])`, "gi")],
    reason: "This word is in your custom blocked list.",
    suggestion: "Rephrase without this word.",
  };
}

/** Rules managed from the admin panel. */
export interface PolicyConfig {
  customRules?: CustomRuleInput[];
  disabledRuleIds?: string[];
}

export interface CustomRuleInput {
  id: number | string;
  label: string;
  phrases: string[];
  severity: Severity;
  category: Category;
  reason: string;
  suggestion: string;
}

function phraseRegex(phrases: string[]): RegExp | null {
  const clean = phrases.map((p) => p.trim()).filter(Boolean);
  if (!clean.length) return null;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`(?<![\\w])(?:${clean.map(esc).join("|")})(?![\\w])`, "gi");
}

export function toRule(c: CustomRuleInput): Rule | null {
  const re = phraseRegex(c.phrases);
  if (!re) return null;
  return {
    id: `custom-${c.id}`,
    category: c.category,
    severity: c.severity,
    label: c.label,
    patterns: [re],
    reason: c.reason || CATEGORY_INFO[c.category]?.description || "Added by the site admin.",
    suggestion: c.suggestion || "Rephrase this part of the message.",
  };
}

/** activeRules() per config object, so custom rule regexes are built once, not on every keystroke. */
const rulesByConfig = new WeakMap<PolicyConfig, Rule[]>();
const NO_CONFIG: PolicyConfig = {};

export function activeRules(config: PolicyConfig = NO_CONFIG): Rule[] {
  const known = rulesByConfig.get(config);
  if (known) return known;
  const disabled = new Set(config.disabledRuleIds ?? []);
  const rules = [
    ...RULES.filter((r) => !disabled.has(r.id)),
    ...(config.customRules ?? []).map(toRule).filter((r): r is Rule => r !== null),
  ];
  rulesByConfig.set(config, rules);
  return rules;
}

/** The user's own blocked words as a rule, built once per word list. */
let lastCustom: { key: string; rule: Rule | null } = { key: "", rule: null };
function customRuleFor(words: string[]): Rule | null {
  const key = words.join("\n");
  if (key !== lastCustom.key) lastCustom = { key, rule: customRule(words) };
  return lastCustom.rule;
}

/** A global ("g") version of each pattern, made once. Reused with lastIndex reset to 0. */
const globalPatterns = new WeakMap<RegExp, RegExp>();
function globalPattern(p: RegExp): RegExp {
  if (p.flags.includes("g")) return p;
  let g = globalPatterns.get(p);
  if (!g) globalPatterns.set(p, (g = new RegExp(p.source, p.flags + "g")));
  return g;
}

export function analyzeMessage(text: string, customWords: string[] = [], config: PolicyConfig = NO_CONFIG): AnalysisResult {
  const custom = customRuleFor(customWords);
  const rules = custom ? [...activeRules(config), custom] : activeRules(config);

  const raw: Finding[] = [];
  for (const rule of rules) {
    for (const pattern of rule.patterns) {
      const re = globalPattern(pattern);
      re.lastIndex = 0;
      for (let m = re.exec(text); m; m = re.exec(text)) {
        // A zero-length match must still move forward.
        if (m[0] === "") re.lastIndex++;
        const match = m[0].trim();
        if (!match || ALLOWLIST.some((a) => a.test(match))) continue;
        if (rule.accept && !rule.accept(match)) continue;
        const start = (m.index ?? 0) + m[0].indexOf(match);
        raw.push({
          ruleId: rule.id,
          category: rule.category,
          categoryTitle: CATEGORY_INFO[rule.category].title,
          severity: rule.severity,
          label: rule.label,
          match,
          start,
          end: start + match.length,
          reason: rule.reason,
          suggestion: rule.suggestion,
        });
      }
    }
  }

  // Resolve overlaps: keep highest severity (a split word first, so its reason is shown), then longest match.
  const splitFirst = (f: Finding) => (f.ruleId === SPLIT_WORD_RULE_ID ? 1 : 0);
  raw.sort(
    (a, b) =>
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
      splitFirst(b) - splitFirst(a) ||
      b.end - b.start - (a.end - a.start) ||
      a.start - b.start,
  );
  const findings: Finding[] = [];
  for (const f of raw) {
    if (findings.some((k) => f.start < k.end && k.start < f.end)) continue;
    findings.push(f);
  }
  findings.sort((a, b) => a.start - b.start);

  const counts: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;

  const score = Math.min(
    100,
    findings.reduce((sum, f) => sum + SEVERITY_WEIGHT[f.severity], 0),
  );
  const verdict: Verdict = counts.high > 0 || score >= 40 ? "risky" : score > 0 ? "caution" : "safe";

  // Build segments for highlighting.
  const segments: Segment[] = [];
  let cursor = 0;
  for (const f of findings) {
    if (f.start > cursor) segments.push({ text: text.slice(cursor, f.start) });
    segments.push({ text: text.slice(f.start, f.end), finding: f });
    cursor = f.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });

  return { verdict, score, findings, counts, segments };
}

/** Splits a pasted conversation into individual messages (blank line or "---" separated). */
export function splitMessages(text: string): string[] {
  return text
    .split(/\n\s*(?:-{3,}\s*)?\n/)
    .map((m) => m.trim())
    .filter(Boolean);
}

/** Character ranges of each message in a pasted conversation (blank line or "---" separated). */
export function messageRanges(text: string): { start: number; end: number }[] {
  const ranges: { start: number; end: number }[] = [];
  const sep = /\n\s*(?:-{3,}\s*)?\n/g;
  let last = 0;
  const push = (s: number, e: number) => {
    const chunk = text.slice(s, e);
    const lead = chunk.length - chunk.trimStart().length;
    const trimmed = chunk.trim();
    if (trimmed) ranges.push({ start: s + lead, end: s + lead + trimmed.length });
  };
  for (const m of text.matchAll(sep)) {
    push(last, m.index ?? 0);
    last = (m.index ?? 0) + m[0].length;
  }
  push(last, text.length);
  return ranges;
}
