/**
 * Spelling & grammar helpers. Spelling runs in a Web Worker (see
 * src/workers/spell.worker.ts) using a Hunspell en-US dictionary; the grammar
 * checks here are lightweight rules that run instantly on the main thread.
 */
import { useEffect, useRef, useState } from "react";

export interface WritingIssue {
  kind: "spelling" | "grammar";
  start: number;
  end: number;
  match: string;
  label: string;
  message: string;
  replacements: string[];
}

/** Ranges that should never be spell-checked (links, emails, @handles, code). */
function excludedRanges(text: string) {
  const out: [number, number][] = [];
  const re = /\{\{\s*\w+\s*\}\}|\b(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w-]+\.[\w.]+|@[\w.]+|`[^`]*`|\b[\w-]+\.(?:com|net|org|io|co|dev|app)\b/gi;
  for (const m of text.matchAll(re)) out.push([m.index!, m.index! + m[0].length]);
  return out;
}

/**
 * Capitalized words in the middle of a sentence ("Hi Sarah,") or alone on a
 * line (a signature) are almost always names, so they're not spell-checked.
 */
function looksLikeName(text: string, start: number, end: number) {
  const before = text.slice(0, start).replace(/[ \t]+$/, "");
  const midSentence = before.length > 0 && !/[.!?\n]$/.test(before) && !/^\s*$/.test(before.slice(before.lastIndexOf("\n") + 1));
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  let lineEnd = text.indexOf("\n", end);
  if (lineEnd === -1) lineEnd = text.length;
  const aloneOnLine = /^[A-Za-z'’ -]+$/.test(text.slice(lineStart, lineEnd).trim()) && text.slice(lineStart, lineEnd).trim().split(/\s+/).length <= 3 && lineStart > 0;
  return midSentence || aloneOnLine;
}

export interface Token {
  word: string;
  start: number;
  end: number;
}

export function spellTokens(text: string): Token[] {
  const skip = excludedRanges(text);
  const tokens: Token[] = [];
  for (const m of text.matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)) {
    const start = m.index!;
    const end = start + m[0].length;
    const word = m[0].replace(/’/g, "'");
    if (word.length < 2) continue;
    if (/\d/.test(text[start - 1] ?? "") || /\d/.test(text[end] ?? "")) continue; // e.g. 3rd, mp4
    if (/[A-Z]/.test(word.slice(1)) && word !== word.toUpperCase()) continue; // camelCase brands
    if (word.length <= 5 && word === word.toUpperCase()) continue; // acronyms: SEO, USA
    if (skip.some(([s, e]) => start < e && s < end)) continue;
    if (/^[A-Z][a-z]/.test(word) && looksLikeName(text, start, end)) continue;
    tokens.push({ word, start, end });
  }
  return tokens;
}

const AN_EXCEPTIONS = /^(?:uni|use|usu|usa|uti|eu|one|once|ure)/i;
const A_EXCEPTIONS = /^(?:hour|honest|honor|honour|heir)/i;

export function grammarIssues(text: string): WritingIssue[] {
  const out: WritingIssue[] = [];
  const add = (start: number, match: string, label: string, message: string, replacements: string[]) =>
    out.push({ kind: "grammar", start, end: start + match.length, match, label, message, replacements });

  // Template placeholders that were never filled in: {{buyer_name}}
  for (const m of text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)) {
    out.push({
      kind: "grammar",
      start: m.index!,
      end: m.index! + m[0].length,
      match: m[0],
      label: "Unfilled placeholder",
      message: `Replace ${m[0]} with the real ${m[1].replace(/_/g, " ")} before sending.`,
      replacements: [],
    });
  }

  // Repeated words: "the the"
  for (const m of text.matchAll(/\b([A-Za-z]+)(\s+)\1\b/gi)) {
    if (/^(?:that|had|is|bye|ha|no|very|so)$/i.test(m[1])) continue;
    add(m.index!, m[0], "Repeated word", `“${m[1]}” appears twice in a row.`, [m[1]]);
  }

  // Lowercase "i" as a pronoun: "i think", "i'm"
  for (const m of text.matchAll(/(?<![\w'’@.])i(?=(?:['’](?:m|ll|ve|d))?(?![\w.]))/g)) {
    add(m.index!, "i", "Capitalization", "The pronoun “I” is always capitalized.", ["I"]);
  }

  // Sentence should start with a capital letter.
  for (const m of text.matchAll(/(?:^|[.!?]\s+|\n\s*)([a-z][a-z'’]*)/g)) {
    const word = m[1];
    const start = m.index! + m[0].length - word.length;
    if (/^i(?:['’]|$)/.test(word)) continue; // handled by the "I" rule
    if (/^(?:e\.g|i\.e)\b/i.test(text.slice(start, start + 4))) continue;
    if (/\b(?:e\.g|i\.e|etc|vs|approx|mr|mrs|ms|dr)\.\s+$/i.test(text.slice(Math.max(0, start - 8), start))) continue;
    // Skip things that look like URLs or file names
    if (/[\w/]/.test(text[start - 1] ?? "") && text[start - 1] !== "\n") continue;
    add(start, word, "Capitalization", "Start the sentence with a capital letter.", [word[0].toUpperCase() + word.slice(1)]);
  }

  // a / an
  for (const m of text.matchAll(/\b(a|an|A|An)\s+([A-Za-z]+)/g)) {
    const [, art, next] = m;
    const vowel = /^[aeiou]/i.test(next);
    const wantsAn = (vowel && !AN_EXCEPTIONS.test(next)) || A_EXCEPTIONS.test(next);
    const isAn = art.toLowerCase() === "an";
    if (wantsAn === isAn) continue;
    const fix = wantsAn ? (art === "A" ? "An" : "an") : art === "An" ? "A" : "a";
    add(m.index!, art, "Article", `Use “${fix}” before “${next}”.`, [fix]);
  }

  // Double spaces
  for (const m of text.matchAll(/(?<=\S) {2,}(?=\S)/g)) {
    add(m.index!, m[0], "Extra spaces", "Use a single space between words.", [" "]);
  }

  // Remove overlaps (first wins)
  out.sort((a, b) => a.start - b.start);
  return out.filter((w, i) => !out.slice(0, i).some((p) => w.start < p.end && p.start < w.end));
}

/** Spell-checks `text` in a Web Worker, debounced. Returns spelling issues. */
export function useSpelling(text: string, ignored: Set<string>, enabled = true): { issues: WritingIssue[]; ready: boolean } {
  const workerRef = useRef<Worker | null>(null);
  const cache = useRef(new Map<string, string[] | null>());
  const reqId = useRef(0);
  const [version, setVersion] = useState(0);
  const [ready, setReady] = useState(false);

  // Start the worker (and its ~500 KB dictionary download) on the first text, or when the
  // browser is idle, never during page load.
  const [started, setStarted] = useState(false);
  const hasText = text.length > 0;
  useEffect(() => {
    if (started || !enabled) return;
    if (hasText) {
      setStarted(true);
      return;
    }
    const start = () => setStarted(true);
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 8000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(start, 3000);
    return () => clearTimeout(t);
  }, [started, enabled, hasText]);

  useEffect(() => {
    if (!enabled || !started) return;
    const w = new Worker(new URL("../workers/spell.worker.ts", import.meta.url));
    w.onmessage = (e: MessageEvent<{ id: number; results?: Record<string, string[] | null> }>) => {
      if (!e.data.results) return;
      for (const [k, v] of Object.entries(e.data.results)) cache.current.set(k, v);
      setReady(true);
      setVersion((v) => v + 1);
    };
    workerRef.current = w;
    w.postMessage({ id: ++reqId.current, words: [] }); // warm up dictionary
    return () => w.terminate();
  }, [enabled, started]);

  const tokens = enabled ? spellTokens(text) : [];

  useEffect(() => {
    if (!enabled || !started) return;
    const t = setTimeout(() => {
      const unknown = [...new Set(tokens.map((t) => t.word))].filter((w) => !cache.current.has(w));
      if (unknown.length) workerRef.current?.postMessage({ id: ++reqId.current, words: unknown });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, enabled, started]);

  void version; // re-render trigger when results arrive
  const issues: WritingIssue[] = [];
  for (const t of tokens) {
    const r = cache.current.get(t.word);
    if (!r || ignored.has(t.word.toLowerCase())) continue;
    issues.push({
      kind: "spelling",
      start: t.start,
      end: t.end,
      match: text.slice(t.start, t.end),
      label: "Spelling",
      message: r.length ? "This word may be misspelled." : "Word not found in the dictionary.",
      replacements: r,
    });
  }
  return { issues, ready };
}
