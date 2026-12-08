"use client";

import { Fragment, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { analyzeMessage, messageRanges, type Finding, type PolicyConfig } from "@/lib/analyzer";
import type { Template, TemplateCategoryInfo } from "@/lib/templates";
import type { Severity } from "@/lib/rules";
import { grammarIssues, useSpelling, type WritingIssue } from "@/lib/writing";
import { AI_KEY_ANCHOR, AI_MAX_MESSAGE } from "@/lib/ai/constants";
import { handOff, takeHandoff } from "@/lib/handoff";
import { TONE, type Tone } from "@/components/checker-styles";
import { CheckIcon, CloseIcon, SparkleIcon, SpinnerIcon } from "@/components/checker-icons";
import type { AiPolish } from "@/components/AiPolishPanel";
import { useMe } from "@/hooks/useMe";
import { AddKeyLink, AiKeyBadge, rateAiAnswer, statusAfterAnswer, useAiStatus } from "@/components/AiShared";
import { replaceTextareaValue, useVersionHistory, type Version, type VersionSource } from "@/hooks/useVersionHistory";
import { UndoToast, VersionsButton, useUndoShortcut } from "@/components/VersionHistory";

/* Loaded only when first needed, so they aren't part of the page's first download. */
const loadTemplateBrowser = () => import("@/components/TemplateBrowser");
const loadAiPolishPanel = () => import("@/components/AiPolishPanel");
const TemplateBrowser = dynamic(loadTemplateBrowser, {
  ssr: false,
  loading: () => <p className="p-6 text-sm text-neutral-500">Loading templates…</p>,
});
const AiPolishPanel = dynamic(loadAiPolishPanel, { ssr: false });
const VersionsPanel = dynamic(() => import("@/components/VersionsPanel").then((m) => m.VersionsPanel), { ssr: false });

/* ------------------------------------------------------------------ */
/* Styling tokens                                                      */
/* ------------------------------------------------------------------ */


const VERDICT = {
  empty: { label: "", text: "", color: "#e5e5e5" },
  safe: { label: "Safe to send", text: "text-emerald-600 dark:text-emerald-400", color: "#10b981" },
  caution: { label: "Medium risk", text: "text-amber-600 dark:text-amber-400", color: "#f59e0b" },
  risky: { label: "High risk", text: "text-red-600 dark:text-red-400", color: "#ef4444" },
} as const;

/** Words in the result legend ("1 high", "2 spelling"). */
const TONE_WORD: Record<Tone, string> = { high: "high", medium: "medium", low: "low", writing: "spelling & grammar" };

const WEIGHT: Record<Severity, number> = { high: 40, medium: 15, low: 3 };
const WORDS_KEY = "fmg-custom-words";
const DICT_KEY = "fmg-dictionary";
/** The message in the editor, so a page refresh keeps it (this browser only). */
const DRAFT_KEY = "fmg-draft";
/** Earlier versions of the message (this browser only). */
const VERSIONS_KEY = "fmg-versions";

/* Both editor layers must share exactly these text metrics. */
const EDITOR_TEXT = "px-4 py-5 sm:px-6 text-[17px] leading-8 font-sans whitespace-pre-wrap break-words";

/** One row in the issue list: either a policy finding or a writing (spelling/grammar) issue. */
type Item = {
  key: string;
  start: number;
  end: number;
  match: string;
  tone: Tone;
  finding?: Finding;
  writing?: WritingIssue;
};

type Filter = Tone | "all";


/* ------------------------------------------------------------------ */

interface Props {
  templates: Template[];
  categories: TemplateCategoryInfo[];
  /** Custom and disabled rules from the admin panel. */
  policyConfig: PolicyConfig;
  /** Words the admin marked as always spelled correctly. */
  siteDictionary: string[];
  /** An AI key is configured and AI is turned on. */
  aiAvailable?: boolean;
}

export default function MessageChecker({
  templates,
  categories,
  policyConfig,
  siteDictionary,
  aiAvailable = false,
}: Props) {
  // The page is static, so who is signed in comes from the browser (GET /api/me).
  // While unknown, assume signed in: the AI request itself checks, and a 401 shows "Sign in".
  const me = useMe();
  const signedIn = me !== null;
  // Which key AI uses for this user ("Your key" / "Site AI · N left"); loaded once they are signed in.
  const [aiStatus, setAiStatus] = useAiStatus(aiAvailable && !!me);
  const [text, setText] = useState("");
  const [conversation, setConversation] = useState(false);
  const [customInput, setCustomInput] = useState("");
  const [dictionary, setDictionary] = useState<string[]>([]);
  const [checkWriting, setCheckWriting] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [cursor, setCursor] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [aiPolish, setAiPolish] = useState<AiPolish | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  /** The last AI error links to the account page ("Add your own key" / "Check it in your account"). */
  const [aiErrorLink, setAiErrorLink] = useState<"add" | "check" | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** The last replacement, for "Undo". */
  const [undo, setUndo] = useState<{ id: number; message: string; previous: string; applied: string } | null>(null);
  const { versions, save: saveVersion, reset: resetVersions } = useVersionHistory(VERSIONS_KEY);

  const taRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const aiPanelRef = useRef<HTMLDivElement>(null);
  const pendingSelection = useRef<[number, number] | null>(null);

  /* ---------- persisted settings ---------- */
  useEffect(() => {
    let start = "";
    try {
      start = localStorage.getItem(DRAFT_KEY) ?? "";
    } catch {}
    const handoff = takeHandoff();
    if (handoff?.text && handoff.text !== start) {
      // A message from another page replaces the draft: keep the draft as a version first.
      saveVersion(start);
      if (handoff.source) saveVersion(handoff.text, handoff.source);
      start = handoff.text;
    }
    setText(start);
    setDraftReady(true);
    try {
      setCustomInput(localStorage.getItem(WORDS_KEY) ?? "");
      setDictionary(JSON.parse(localStorage.getItem(DICT_KEY) ?? "[]"));
    } catch {}
  }, [saveVersion]);
  useEffect(() => {
    if (!draftReady) return;
    try {
      if (text) localStorage.setItem(DRAFT_KEY, text);
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }, [text, draftReady]);
  useEffect(() => {
    try {
      localStorage.setItem(WORDS_KEY, customInput);
      localStorage.setItem(DICT_KEY, JSON.stringify(dictionary));
    } catch {}
  }, [customInput, dictionary]);

  /* ---------- editor sizing & programmatic selection ---------- */
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.max(ta.scrollHeight, 300)}px`;
    if (pendingSelection.current) {
      const [s, e] = pendingSelection.current;
      pendingSelection.current = null;
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(s, e);
      setCursor(s);
    }
  }, [text]);

  /* ---------- analysis ---------- */
  const customWords = useMemo(
    () => customInput.split(/[,\n]/).map((w) => w.trim()).filter(Boolean),
    [customInput],
  );
  const ignored = useMemo(
    () => new Set([...dictionary, ...siteDictionary].map((w) => w.toLowerCase())),
    [dictionary, siteDictionary],
  );

  // The analysis and the highlights follow a deferred copy of the text, so typing never waits
  // for them: React shows each keystroke first and re-runs the checks when it has time.
  const deferredText = useDeferredValue(text);
  const policy = useMemo(() => analyzeMessage(deferredText, customWords, policyConfig), [deferredText, customWords, policyConfig]);
  const { issues: spelling } = useSpelling(deferredText, ignored, checkWriting);
  const grammar = useMemo(() => (checkWriting ? grammarIssues(deferredText) : []), [deferredText, checkWriting]);

  const items: Item[] = useMemo(() => {
    const list: Item[] = policy.findings.map((f) => ({
      key: `p-${f.start}-${f.ruleId}`,
      start: f.start,
      end: f.end,
      match: f.match,
      tone: f.severity,
      finding: f,
    }));
    const overlaps = (w: WritingIssue) => list.some((p) => w.start < p.end && p.start < w.end);
    const writing = [...spelling, ...grammar]
      .sort((a, b) => a.start - b.start)
      .filter((w, i, arr) => !overlaps(w) && !arr.slice(0, i).some((p) => w.start < p.end && p.start < w.end));
    for (const w of writing) {
      list.push({ key: `w-${w.start}-${w.kind}-${w.match}`, start: w.start, end: w.end, match: w.match, tone: "writing", writing: w });
    }
    return list.sort((a, b) => a.start - b.start);
  }, [policy.findings, spelling, grammar]);

  const counts = useMemo(() => {
    const c: Record<Tone, number> = { high: 0, medium: 0, low: 0, writing: 0 };
    items.forEach((i) => c[i.tone]++);
    return c;
  }, [items]);

  const policyCount = counts.high + counts.medium + counts.low;
  const score = Math.min(100, counts.high * WEIGHT.high + counts.medium * WEIGHT.medium + counts.low * WEIGHT.low);
  const verdict: keyof typeof VERDICT = !text.trim()
    ? "empty"
    : counts.high > 0 || score >= 40
      ? "risky"
      : policyCount
        ? "caution"
        : "safe";

  /* ---------- active item: under cursor, else last clicked ---------- */
  const active = useMemo(() => {
    if (cursor !== null) {
      const i = items.findIndex((f) => cursor >= f.start && cursor <= f.end);
      if (i !== -1) return i;
    }
    return selected !== null && selected < items.length ? selected : null;
  }, [cursor, selected, items]);

  useEffect(() => {
    if (active === null) return;
    listRef.current?.querySelector(`[data-idx="${active}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);

  const messages = useMemo(() => {
    if (!conversation) return [];
    return messageRanges(deferredText).map((r) => {
      const fs = items.filter((f) => f.tone !== "writing" && f.start >= r.start && f.start < r.end);
      const worst: Severity | null = fs.some((f) => f.tone === "high")
        ? "high"
        : fs.some((f) => f.tone === "medium")
          ? "medium"
          : fs.length
            ? "low"
            : null;
      return { ...r, preview: deferredText.slice(r.start, r.end), count: fs.length, worst };
    });
  }, [conversation, deferredText, items]);

  /* ---------- actions ---------- */
  function selectRange(start: number, end: number) {
    const ta = taRef.current;
    if (!ta) return;
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(start, end);
    setCursor(start);
    const mark = document.querySelector(`[data-mark-start="${start}"]`) as HTMLElement | null;
    (mark ?? ta).scrollIntoView({ block: "center", behavior: "smooth" });
  }

  function pick(i: number) {
    setSelected(i);
    selectRange(items[i].start, items[i].end);
  }

  function replace(item: Item, value: string) {
    // The items can be one render behind the text (deferred); don't edit a range that moved.
    if (text.slice(item.start, item.end) !== item.match) return;
    const caret = item.start + value.length;
    setSelected(null);
    // Typed into the textarea, so Ctrl/Cmd+Z can undo a single fix too.
    if (replaceTextareaValue(taRef.current, value, item.start, item.end)) {
      taRef.current?.setSelectionRange(caret, caret);
      setCursor(caret);
      return;
    }
    pendingSelection.current = [caret, caret];
    setText(text.slice(0, item.start) + value + text.slice(item.end));
  }

  /**
   * Every action that replaces the whole message goes through here: the current text is
   * saved as a version first (so nothing is lost), the new text is typed into the textarea
   * (so the browser's own undo works), and `source` records the new text as a version.
   */
  function replaceText(next: string, opts: { source?: VersionSource; undo?: string; caretAtStart?: boolean } = {}) {
    const previous = text;
    if (next === previous) return;
    saveVersion(previous);
    if (opts.source) saveVersion(next, opts.source);
    setSelected(null);
    if (!replaceTextareaValue(taRef.current, next)) {
      pendingSelection.current = [next.length, next.length];
      setText(next);
    }
    if (opts.caretAtStart) pendingSelection.current = [0, 0];
    setUndo(opts.undo ? { id: Date.now(), message: opts.undo, previous, applied: next } : null);
  }

  function undoReplace() {
    if (!undo) return;
    replaceText(undo.previous);
    setUndo(null);
  }
  const closeUndo = useCallback(() => setUndo(null), []);
  const closeVersions = useCallback(() => setShowVersions(false), []);
  useUndoShortcut(undo ? undoReplace : null);

  // The Undo bar only makes sense while the replaced text is still there.
  useEffect(() => {
    if (undo && text !== undo.applied) setUndo(null);
  }, [text, undo]);

  function restoreVersion(v: Version, label: string) {
    setShowVersions(false);
    replaceText(v.text, { undo: `${label} restored` });
  }

  function fixAllWriting() {
    const fixable = items.filter((i) => i.writing && i.writing.replacements.length);
    if (!fixable.length) return;
    let next = text;
    for (const i of [...fixable].sort((a, b) => b.start - a.start)) {
      next = next.slice(0, i.start) + i.writing!.replacements[0] + next.slice(i.end);
    }
    replaceText(next, { source: "fix-all", undo: "Spelling and grammar fixed" });
  }

  function applyTemplate(value: string) {
    // No confirm needed: the current message is kept in Versions.
    setShowTemplates(false);
    replaceText(value, { source: "template", undo: "Template inserted", caretAtStart: true });
  }

  const original = versions[0]?.source === "original" ? versions[0] : null;

  useEffect(() => {
    if (!showTemplates) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowTemplates(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [showTemplates]);

  function addToDictionary(word: string) {
    setDictionary((d) => (d.includes(word.toLowerCase()) ? d : [...d, word.toLowerCase()]));
  }

  /* ---------- AI ---------- */

  async function requestAiPolish(message: string) {
    if (aiLoading) return;
    // Fetch the result panel's code while the AI is thinking.
    void loadAiPolishPanel();
    if (message.trim().length > AI_MAX_MESSAGE) {
      setAiError(`Your message is too long for AI. The limit is ${AI_MAX_MESSAGE.toLocaleString("en-US")} characters.`);
      return;
    }
    setAiLoading(true);
    setAiError(null);
    setAiErrorLink(null);
    try {
      const res = await fetch("/api/ai/polish", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, customWords: customWords.filter((w) => w.length <= 60).slice(0, 100) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.text !== "string") {
        setAiError(
          res.status === 401
            ? "You're signed out. Sign in again to use AI."
            : typeof data?.error === "string"
              ? data.error
              : "AI is busy right now. Please try again later.",
        );
        if (data?.code === "limit") {
          setAiPolish((f) => (f ? { ...f, remaining: 0 } : f));
          setAiStatus((s) => (s && s.source === "site" ? { ...s, remaining: 0 } : s));
        }
        setAiErrorLink(data?.addKey ? "add" : data?.code === "invalid_key" || data?.code === "quota" ? "check" : null);
        return;
      }
      setAiStatus((s) => statusAfterAnswer(s, data));
      setAiPolish({
        id: data.id,
        original: message.trim(),
        text: data.text,
        notes: typeof data.notes === "string" ? data.notes : "",
        remaining: typeof data.remaining === "number" ? data.remaining : null,
        keySource: data.keySource === "user" ? "user" : "site",
        fellBack: data.fellBack === true,
        rating: 0,
      });
    } catch {
      setAiError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setAiLoading(false);
    }
  }

  /** Applies the suggestion, or only the changes the user chose (`chosen`, the composed text). */
  function acceptAiPolish(chosen?: string) {
    if (!aiPolish) return;
    const next = chosen ?? aiPolish.text;
    if (
      text.trim() !== aiPolish.original &&
      !window.confirm("Your message changed after this suggestion was written. Replace it with the suggestion?")
    )
      return;
    replaceText(next, {
      source: "polish",
      undo: next === aiPolish.text ? "Polished version applied" : "Chosen changes applied",
    });
    setAiPolish(null);
    setAiError(null);
  }

  function dismissAiPolish() {
    setAiPolish(null);
    setAiError(null);
    setAiErrorLink(null);
  }

  async function rateAiPolish(rating: 1 | -1) {
    if (!aiPolish) return;
    const { id, rating: before } = aiPolish;
    const set = (r: AiPolish["rating"]) => setAiPolish((f) => (f && f.id === id ? { ...f, rating: r } : f));
    set(rating);
    if (!(await rateAiAnswer(id, rating))) set(before);
  }

  // Bring a new suggestion into view (on phones the button is below the editor).
  const aiPolishId = aiPolish?.id ?? null;
  useEffect(() => {
    if (aiPolishId !== null) aiPanelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [aiPolishId]);

  const updateCursor = () => {
    const ta = taRef.current;
    if (ta) setCursor(ta.selectionStart);
  };

  const visible = items.map((it, i) => ({ it, i })).filter(({ it }) => filter === "all" || it.tone === filter);
  const filterTones = (["high", "medium", "low", "writing"] as Tone[]).filter((t) => counts[t] > 0);
  const effectiveFilter: Filter = filter !== "all" && counts[filter] === 0 ? "all" : filter;

  const tooLong = text.trim().length > AI_MAX_MESSAGE;
  const total = items.length;
  const v = VERDICT[verdict];

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  /** The main green button: Polish with AI, or what the user needs to do first. */
  const btn =
    "inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-700/20 transition hover:bg-emerald-700 active:scale-[0.97]";
  let primary: React.ReactNode = null;
  if (aiAvailable && !conversation) {
    if (!signedIn) {
      primary = (
        <Link href="/login?next=/" onClick={() => handOff(text)} className={btn}>
          <SparkleIcon />
          Sign in to use AI
        </Link>
      );
    } else if (aiStatus && !aiStatus.available) {
      primary = aiStatus.canAddKey ? (
        <Link href={AI_KEY_ANCHOR} className={btn}>
          <SparkleIcon />
          Add your key to use AI
        </Link>
      ) : null;
    } else {
      primary = (
        <button
          onClick={() => requestAiPolish(text)}
          disabled={aiLoading || !text.trim()}
          aria-busy={aiLoading}
          title="Rewrites your message in clear English that follows Fiverr's rules. Sends your message to an AI service."
          className={`${btn} disabled:cursor-not-allowed disabled:bg-emerald-600/40 aria-busy:cursor-wait`}
        >
          {aiLoading ? <SpinnerIcon /> : <SparkleIcon />}
          {aiLoading ? "Polishing…" : "Polish with AI"}
        </button>
      );
    }
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-6">
      {/* ------------------------------ Editor ------------------------------ */}
      <section className="flex min-w-0 animate-fade-up flex-col gap-4" style={{ animationDelay: "100ms" }}>
        <div className="rounded-[20px] bg-white shadow-[0_10px_40px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.04] dark:bg-neutral-900 dark:ring-white/10">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-neutral-100 px-4 pt-3 sm:px-6 sm:pt-4 dark:border-neutral-800">
            <div className="flex gap-5 text-sm" role="tablist">
              {[
                { v: false, l: "Message" },
                { v: true, l: "Conversation" },
              ].map((o) => (
                <button
                  key={o.l}
                  role="tab"
                  aria-selected={conversation === o.v}
                  onClick={() => setConversation(o.v)}
                  className={`-mb-px border-b-2 pb-3 transition ${
                    conversation === o.v
                      ? "border-emerald-600 font-semibold text-emerald-800 dark:text-emerald-400"
                      : "border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                  }`}
                >
                  {o.l}
                </button>
              ))}
            </div>
            <div className="-mr-1.5 flex items-center pb-2">
              <TextButton
                onClick={() => setShowTemplates(true)}
                onPointerEnter={() => void loadTemplateBrowser()}
                onFocus={() => void loadTemplateBrowser()}
              >
                Template
              </TextButton>
              {versions.length > 1 && <VersionsButton count={versions.length} onClick={() => setShowVersions(true)} />}
              {original && text !== original.text && (
                <TextButton
                  title="Put your original message back (you can undo this)"
                  onClick={() => replaceText(original.text, { undo: "Original restored" })}
                >
                  Original
                </TextButton>
              )}
              <TextButton disabled={!text} onClick={copyMessage}>
                {copied ? "Copied" : "Copy"}
              </TextButton>
              <TextButton
                disabled={!text}
                onClick={() => {
                  // A new message starts a new history.
                  setText("");
                  resetVersions();
                  setUndo(null);
                  setSelected(null);
                  setCursor(null);
                  taRef.current?.focus();
                }}
              >
                Clear
              </TextButton>
            </div>
          </div>

          {/* Highlight layer + transparent textarea on top. spellCheck stays on for the browser and Grammarly. */}
          <div className="relative">
            <div aria-hidden className={`${EDITOR_TEXT} pointer-events-none absolute inset-0 text-transparent`}>
              <Highlights text={deferredText} items={items} active={active} />
              {"\n"}
            </div>
            <textarea
              ref={taRef}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setSelected(null);
                setCursor(e.target.selectionStart);
                if (!aiPolish) setAiError(null);
              }}
              onSelect={updateCursor}
              onClick={updateCursor}
              onKeyUp={updateCursor}
              onBlur={() => setCursor(null)}
              spellCheck
              lang="en"
              placeholder={
                conversation
                  ? "Paste a conversation here. Separate messages with a blank line."
                  : "Type or paste your Fiverr message…"
              }
              className={`${EDITOR_TEXT} relative block w-full resize-none overflow-hidden bg-transparent text-neutral-800 caret-emerald-600 outline-none placeholder:text-neutral-400 dark:text-neutral-100`}
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-neutral-100 px-4 py-3 sm:px-6 sm:py-3.5 dark:border-neutral-800">
            <span className={`pl-1 text-xs tabular-nums ${tooLong ? "text-red-600" : "text-neutral-400"}`}>
              {text.length.toLocaleString("en-US")} / {AI_MAX_MESSAGE.toLocaleString("en-US")}
              {primary && signedIn && <span className="hidden text-neutral-400 sm:inline"> · Polish sends your message to an AI service</span>}
            </span>
            {primary && (
              <div className="flex items-center gap-2">
                {signedIn && <AiKeyBadge status={aiStatus} />}
                {primary}
              </div>
            )}
          </div>
        </div>

        {aiAvailable && !conversation && signedIn && !aiPolish && aiError && (
          <p role="alert" className="-mt-1 text-xs leading-5 text-red-600 dark:text-red-400">
            {aiError}
            {aiErrorLink && (
              <>
                {" "}
                <AddKeyLink>{aiErrorLink === "add" ? "Add your key" : "Open your account"}</AddKeyLink>
              </>
            )}
          </p>
        )}

        {/* Checks summary + settings */}
        <div className="text-[13px]">
          <div className="flex items-center justify-between gap-3">
            <p className="text-neutral-500">
              <span className="font-medium text-neutral-900 dark:text-white">Checks:</span> Policy · Contact
              {checkWriting ? " · Spelling" : ""}
            </p>
            <button
              type="button"
              onClick={() => setSettingsOpen((o) => !o)}
              aria-expanded={settingsOpen}
              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              {settingsOpen ? "Done" : "Settings"}
            </button>
          </div>
          {settingsOpen && (
            <div className="mt-3 flex animate-fade-in flex-col gap-5 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
              <label className="flex items-center justify-between gap-4">
                <span>
                  <span className="block text-sm font-medium text-neutral-900 dark:text-white">Spelling &amp; grammar</span>
                  <span className="text-neutral-500">Policy and contact checks are always on.</span>
                </span>
                <Switch on={checkWriting} onChange={setCheckWriting} />
              </label>
              <div>
                <label htmlFor="custom" className="block text-sm font-medium text-neutral-900 dark:text-white">
                  Your blocked words
                </label>
                <p className="mb-2 text-neutral-500">Comma separated. Saved in this browser only.</p>
                <input
                  id="custom"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="e.g. urgent, guarantee, cheap"
                  className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-400 dark:border-neutral-700 dark:bg-neutral-950"
                />
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-900 dark:text-white">Your dictionary</p>
                <p className="text-neutral-500">
                  {dictionary.length
                    ? "These words are never marked as misspelled."
                    : "Use \"Add to dictionary\" on a spelling issue to stop it being flagged."}
                </p>
                {dictionary.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {dictionary.map((w) => (
                      <span key={w} className="flex items-center gap-1 rounded-md bg-neutral-100 py-0.5 pl-2 pr-1 text-xs dark:bg-neutral-800">
                        {w}
                        <button
                          aria-label={`Remove ${w}`}
                          onClick={() => setDictionary((d) => d.filter((x) => x !== w))}
                          className="grid h-4 w-4 place-items-center rounded text-neutral-400 hover:text-neutral-800 dark:hover:text-white"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {aiPolish && (
          <AiPolishPanel
            panelRef={aiPanelRef}
            polish={aiPolish}
            error={aiError}
            errorLink={aiErrorLink}
            loading={aiLoading}
            customWords={customWords}
            policyConfig={policyConfig}
            onAccept={acceptAiPolish}
            onRetry={() => requestAiPolish(aiPolish.original)}
            onDismiss={dismissAiPolish}
            onRate={rateAiPolish}
          />
        )}

        {conversation && messages.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wider text-neutral-400">
              {messages.filter((m) => m.count).length} of {messages.length} messages need attention
            </p>
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {messages.map((m, i) => (
                <li key={i}>
                  <button
                    onClick={() => selectRange(m.start, m.end)}
                    className="flex w-full items-center gap-3 py-2.5 text-left text-sm hover:text-neutral-950 dark:hover:text-white"
                  >
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${m.worst ? TONE[m.worst].dot : "bg-emerald-500"}`} />
                    <span className="min-w-0 flex-1 truncate text-neutral-600 dark:text-neutral-300">{m.preview}</span>
                    <span className="shrink-0 text-xs text-neutral-400">{m.count ? `${m.count} issue${m.count > 1 ? "s" : ""}` : "Clean"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* ------------------------------ Result ------------------------------ */}
      <aside style={{ animationDelay: "180ms" }} className="flex min-w-0 animate-fade-up flex-col p-5 sm:p-6 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] rounded-[20px] bg-white shadow-[0_10px_40px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.04] dark:bg-neutral-900 dark:ring-white/10">
        <div className="flex items-center gap-4">
          <ScoreRing score={score} color={v.color} empty={verdict === "empty"} />
          <div className="min-w-0">
            <p key={verdict} className="animate-fade-in text-lg font-bold tracking-tight text-neutral-900 dark:text-white">
              {verdict === "empty" ? "Ready when you are" : v.label}
            </p>
            <p className="mt-0.5 text-[13px] leading-5 text-neutral-500">
              {verdict === "empty"
                ? "Type or paste a message to check it."
                : total === 0
                  ? "No issues. Safe to send."
                  : `${total} issue${total > 1 ? "s" : ""} · ${verdict === "risky" ? "fix before sending" : "review before sending"}`}
            </p>
          </div>
        </div>

        {verdict === "empty" && (
          <div className="mt-5 border-t border-neutral-100 pt-5 dark:border-neutral-800">
            <p className="text-sm leading-6 text-neutral-500">
              Problem words are marked right in your text as you type, with a safer way to say them.
            </p>
            <button
              onClick={() => setShowTemplates(true)}
              onPointerEnter={() => void loadTemplateBrowser()}
              onFocus={() => void loadTemplateBrowser()}
              className="mt-3 text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Start from a template →
            </button>
          </div>
        )}

        {filterTones.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
            {filterTones.map((t) => {
              const on = effectiveFilter === t;
              return (
                <button
                  key={t}
                  onClick={() => setFilter(on ? "all" : t)}
                  aria-pressed={on}
                  title={on ? "Show all" : "Show only these"}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium transition ${
                    on
                      ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                      : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${TONE[t].dot}`} />
                  {counts[t]} {TONE_WORD[t]}
                </button>
              );
            })}
          </div>
        )}

        {visible.length > 0 && (
          <ol ref={listRef} className="stagger mt-4 min-h-0 flex-1 overflow-y-auto border-t border-neutral-100 dark:border-neutral-800">
            {visible.map(({ it, i }) => (
              <IssueItem
                key={it.key}
                item={it}
                idx={i}
                active={active === i}
                onSelect={() => pick(i)}
                onReplace={(r) => replace(it, r)}
                onIgnore={it.writing?.kind === "spelling" ? () => addToDictionary(it.match) : undefined}
              />
            ))}
          </ol>
        )}

        {text.trim() && (
          <div className="mt-4 flex flex-col gap-2">
            {counts.writing > 0 && (
              <button
                onClick={fixAllWriting}
                className="w-full rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-semibold transition hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                Fix all spelling
              </button>
            )}
            <button
              onClick={copyMessage}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 active:scale-[0.98]"
            >
              <span key={String(copied)} className="inline-flex animate-fade-in items-center gap-2">
                {copied && <CheckIcon />}
                {copied ? "Copied" : "Copy message"}
              </span>
            </button>
          </div>
        )}
      </aside>

      {showTemplates && (
        <div
          className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-neutral-950/40 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={() => setShowTemplates(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Message templates"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-6xl animate-sheet-in flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:animate-pop-in sm:rounded-2xl dark:bg-neutral-900"
          >
            <div className="flex items-center justify-between border-b border-neutral-100 px-5 py-3.5 dark:border-neutral-800">
              <div>
                <p className="font-semibold">Message templates</p>
                <p className="text-xs text-neutral-500">Professional messages that follow Fiverr&apos;s rules.</p>
              </div>
              <button
                onClick={() => setShowTemplates(false)}
                aria-label="Close"
                className="grid h-8 w-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <CloseIcon />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
              <TemplateBrowser templates={templates} categories={categories} onUse={applyTemplate} currentText={text} useLabel="Use in checker" />
            </div>
          </div>
        </div>
      )}

      {showVersions && <VersionsPanel versions={versions} current={text} onRestore={restoreVersion} onClose={closeVersions} />}
      {undo && <UndoToast key={undo.id} message={undo.message} onUndo={undoReplace} onClose={closeUndo} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function Highlights({ text, items, active }: { text: string; items: Item[]; active: number | null }) {
  const out: React.ReactNode[] = [];
  let cursor = 0;
  items.forEach((f, i) => {
    if (f.start < cursor) return;
    if (f.start > cursor) out.push(text.slice(cursor, f.start));
    out.push(
      <mark
        key={i}
        data-mark-start={f.start}
        className={`rounded-[3px] bg-transparent text-transparent transition-colors ${active === i ? TONE[f.tone].markActive : TONE[f.tone].mark}`}
      >
        {text.slice(f.start, f.end)}
      </mark>,
    );
    cursor = f.end;
  });
  out.push(text.slice(cursor));
  return <>{out}</>;
}

function IssueItem({
  item,
  idx,
  active,
  onSelect,
  onReplace,
  onIgnore,
}: {
  item: Item;
  idx: number;
  active: boolean;
  onSelect: () => void;
  onReplace: (v: string) => void;
  onIgnore?: () => void;
}) {
  const f = item.finding;
  const w = item.writing;
  const shown = item.match.trim() ? item.match : "␣".repeat(Math.min(item.match.length, 3));
  const title = f ? f.categoryTitle : w!.kind === "spelling" ? "Spelling" : "Grammar";
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <li data-idx={idx} style={{ "--i": idx } as React.CSSProperties} className="border-b border-neutral-100 dark:border-neutral-800">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={active}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onSelect();
          }
        }}
        className="group cursor-pointer rounded-lg py-3.5 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
      >
        <div className="flex items-baseline gap-2.5">
          <span className={`relative -top-px h-1.5 w-1.5 shrink-0 rounded-full ${TONE[item.tone].dot}`} />
          <p className="min-w-0 flex-1 text-sm font-medium text-neutral-900 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-400">{title}</p>
          <span className="max-w-[45%] truncate text-xs text-neutral-400">“{shown}”</span>
        </div>
        <p className="mt-1 pl-4 text-[13px] leading-5 text-neutral-500">
          {f ? (active ? f.reason : f.label) : w!.message}
        </p>

        {active && f && (
          <p className="ml-4 mt-2.5 animate-fade-in rounded-lg bg-emerald-50 px-3 py-2.5 text-[13px] leading-5 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">
            <span className="font-semibold">Try: </span>
            {f.suggestion}
          </p>
        )}

        {active && w && (
          <div className="ml-4 mt-2.5 flex animate-fade-in flex-wrap items-center gap-1.5">
            {w.replacements.map((r) => (
              <button
                key={r}
                onClick={stop(() => onReplace(r))}
                className="rounded-md bg-neutral-100 px-2 py-1 text-[13px] font-medium text-neutral-800 transition hover:bg-emerald-50 hover:text-emerald-800 dark:bg-neutral-800 dark:text-neutral-200"
              >
                {r.trim() ? r : "Fix spacing"}
              </button>
            ))}
            {onIgnore && (
              <button onClick={stop(onIgnore)} className="ml-1 text-[13px] text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
                Add to dictionary
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

function ScoreRing({ score, color, empty }: { score: number; color: string; empty: boolean }) {
  const r = 15.5;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[84px] w-[84px] shrink-0" title={empty ? undefined : `Risk ${score} / 100`}>
      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
        <circle cx="18" cy="18" r={r} fill="none" strokeWidth="3.5" className="stroke-neutral-100 dark:stroke-neutral-800" />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * score) / 100}
          style={{ transition: "stroke-dashoffset .5s ease, stroke .4s ease" }}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[22px] font-bold tabular-nums tracking-tight">
        {empty ? "–" : score}
      </span>
    </div>
  );
}

function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"}`}
    >
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

function TextButton({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className="rounded-md px-1.5 py-1 text-[13px] text-neutral-500 sm:px-2 transition hover:text-neutral-900 disabled:pointer-events-none disabled:opacity-40 dark:hover:text-white"
    >
      {children}
    </button>
  );
}
