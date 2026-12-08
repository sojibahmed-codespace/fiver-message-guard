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
import { CopyIcon, CheckIcon, TrashIcon, ChevronIcon, SettingsIcon, BulbIcon, ShieldIcon, WandIcon, TemplateIcon, CloseIcon, CheckCircleIcon, SpinnerIcon } from "@/components/checker-icons";
import type { AiPolish } from "@/components/AiPolishPanel";
import { useMe } from "@/hooks/useMe";
import { AddKeyLink, AiKeyBadge, rateAiAnswer, statusAfterAnswer, useAiStatus } from "@/components/AiShared";
import { replaceTextareaValue, useVersionHistory, type Version, type VersionSource } from "@/hooks/useVersionHistory";
import { RestoreIcon, UndoToast, VersionsButton, useUndoShortcut } from "@/components/VersionHistory";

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
  empty: { title: "Waiting for a message", sub: "Type or paste a message to check it.", color: "#a3a3a3" },
  safe: { title: "Looks clean", sub: "No policy issues found. Safe to send.", color: "#10b981" },
  caution: { title: "Review before sending", sub: "Some words may trigger Fiverr's filter.", color: "#f59e0b" },
  risky: { title: "Likely policy violation", sub: "Fix the highlighted words before sending.", color: "#ef4444" },
} as const;

const WEIGHT: Record<Severity, number> = { high: 40, medium: 15, low: 3 };
const WORDS_KEY = "fmg-custom-words";
const DICT_KEY = "fmg-dictionary";
/** The message in the editor, so a page refresh keeps it (this browser only). */
const DRAFT_KEY = "fmg-draft";
/** Earlier versions of the message (this browser only). */
const VERSIONS_KEY = "fmg-versions";

/* Both editor layers must share exactly these text metrics. */
const EDITOR_TEXT = "px-4 py-4 text-[15px] leading-7 font-sans whitespace-pre-wrap break-words";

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
    ta.style.height = `${Math.max(ta.scrollHeight, 280)}px`;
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
  // Polish works on any message, with or without policy issues.
  const showAi = aiAvailable && !conversation && text.trim().length > 0;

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

  function acceptAiPolish() {
    if (!aiPolish) return;
    if (
      text.trim() !== aiPolish.original &&
      !window.confirm("Your message changed after this suggestion was written. Replace it with the suggestion?")
    )
      return;
    replaceText(aiPolish.text, { source: "polish", undo: "Polished version applied" });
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

  const verdictSub =
    verdict === "empty"
      ? VERDICT.empty.sub
      : counts.writing > 0
        ? `${verdict === "safe" ? "No policy issues." : VERDICT[verdict].sub} ${counts.writing} spelling & grammar suggestion${counts.writing > 1 ? "s" : ""}.`
        : VERDICT[verdict].sub;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_440px] lg:grid-rows-[auto_1fr] lg:gap-x-6">
      {/* ------------------------------ Editor ------------------------------ */}
      <section className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1">
        <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
            <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 text-[13px] dark:bg-neutral-800" role="tablist">
              {[
                { v: false, l: "Single message" },
                { v: true, l: "Conversation" },
              ].map((o) => (
                <button
                  key={o.l}
                  role="tab"
                  aria-selected={conversation === o.v}
                  onClick={() => setConversation(o.v)}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    conversation === o.v
                      ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white"
                      : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
                  }`}
                >
                  {o.l}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowTemplates(true)}
                onPointerEnter={() => void loadTemplateBrowser()}
                onFocus={() => void loadTemplateBrowser()}
                className="mr-1 flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1.5 text-[13px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30 dark:hover:bg-emerald-500/20"
              >
                <TemplateIcon />
                Templates
              </button>
              {versions.length > 1 && <VersionsButton count={versions.length} onClick={() => setShowVersions(true)} />}
              {original && text !== original.text && (
                <ToolbarButton
                  aria-label="Back to original"
                  title="Put your original message back (you can undo this)"
                  onClick={() => replaceText(original.text, { undo: "Original restored" })}
                >
                  <RestoreIcon />
                  <span className="hidden sm:inline">Back to original</span>
                </ToolbarButton>
              )}
              <ToolbarButton
                aria-label="Copy message"
                disabled={!text}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  } catch {}
                }}
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
                <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
              </ToolbarButton>
              <ToolbarButton
                aria-label="Clear message"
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
                <TrashIcon />
                <span className="hidden sm:inline">Clear</span>
              </ToolbarButton>
            </div>
          </div>

          {/* Highlight layer + transparent textarea on top.
              spellCheck is on so the browser's own spell checker and the
              Grammarly extension both work on this textarea. */}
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
                  : "Type or paste your Fiverr message here…"
              }
              className={`${EDITOR_TEXT} relative block w-full resize-none overflow-hidden bg-transparent text-neutral-900 caret-emerald-600 outline-none placeholder:text-neutral-400 dark:text-neutral-100`}
            />
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-neutral-200 px-4 py-2 text-xs text-neutral-500 dark:border-neutral-800">
            <span>
              {text.length.toLocaleString()} characters · {text.trim() ? text.trim().split(/\s+/).length : 0} words
            </span>
            <span className="hidden items-center gap-3 sm:flex">
              {(["high", "medium", "low", "writing"] as Tone[]).map((s) => (
                <span key={s} className="flex items-center gap-1.5">
                  <span className={`h-1.5 w-3 rounded-full ${TONE[s].dot}`} />
                  {s === "writing" ? "Spelling & grammar" : `${TONE[s].label} risk`}
                </span>
              ))}
            </span>
          </div>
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

        {/* Conversation breakdown */}
        {conversation && messages.length > 0 && (
          <div className="rounded-2xl border border-neutral-200 bg-white p-2 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
            <p className="px-2 pb-1 pt-1 text-xs font-medium uppercase tracking-wide text-neutral-500">
              {messages.filter((m) => m.count).length} of {messages.length} messages need attention
            </p>
            <ul>
              {messages.map((m, i) => (
                <li key={i}>
                  <button
                    onClick={() => selectRange(m.start, m.end)}
                    className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm hover:bg-neutral-50 dark:hover:bg-neutral-800/60"
                  >
                    <span className="w-6 shrink-0 text-xs tabular-nums text-neutral-400">#{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-neutral-700 dark:text-neutral-300">{m.preview}</span>
                    {m.worst ? (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE[m.worst].pill}`}>
                        {m.count} issue{m.count > 1 ? "s" : ""}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">
                        Clean
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* ------------------------------ Settings ---------------------------- */}
      <section className="order-last lg:order-none lg:col-start-1 lg:row-start-2">
        <details className="group rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium">
            <span className="flex items-center gap-2">
              <SettingsIcon />
              Detection settings
            </span>
            <span className="text-neutral-400 transition group-open:rotate-180">
              <ChevronIcon />
            </span>
          </summary>
          <div className="flex flex-col gap-5 border-t border-neutral-200 px-4 py-4 dark:border-neutral-800">
            <label className="flex items-start justify-between gap-4">
              <span>
                <span className="block text-sm font-medium">Spelling &amp; grammar check</span>
                <span className="block text-xs text-neutral-500">
                  Underlines misspelled words and common grammar mistakes in purple, with one-click fixes. Works alongside
                  the Grammarly browser extension and your browser&apos;s spell checker.
                </span>
              </span>
              <Switch checked={checkWriting} onChange={setCheckWriting} />
            </label>
            <div>
              <label htmlFor="custom" className="block text-sm font-medium">
                Your blocked words
              </label>
              <p className="mb-2 text-xs text-neutral-500">Comma separated. Saved in this browser only.</p>
              <input
                id="custom"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="e.g. urgent, guarantee, cheap"
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-950"
              />
            </div>
            {dictionary.length > 0 && (
              <div>
                <p className="text-sm font-medium">Your dictionary</p>
                <p className="mb-2 text-xs text-neutral-500">Words you added are never marked as misspelled.</p>
                <div className="flex flex-wrap gap-1.5">
                  {dictionary.map((w) => (
                    <span
                      key={w}
                      className="flex items-center gap-1 rounded-full bg-neutral-100 py-0.5 pl-2.5 pr-1 text-xs dark:bg-neutral-800"
                    >
                      {w}
                      <button
                        aria-label={`Remove ${w}`}
                        onClick={() => setDictionary((d) => d.filter((x) => x !== w))}
                        className="grid h-4 w-4 place-items-center rounded-full text-neutral-400 hover:bg-neutral-200 hover:text-neutral-700 dark:hover:bg-neutral-700"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </details>
      </section>

      {/* ------------------------------ Results ----------------------------- */}
      <aside className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100vh-3rem)] dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center gap-4 border-b border-neutral-200 p-5 dark:border-neutral-800">
          <ScoreRing score={score} color={VERDICT[verdict].color} />
          <div className="min-w-0">
            <p className="font-semibold">{VERDICT[verdict].title}</p>
            <p className="text-sm text-neutral-500">{verdictSub}</p>
            {(counts.writing > 0 || showAi) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {counts.writing > 0 && (
                  <button
                    onClick={fixAllWriting}
                    className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3 py-1 text-xs font-medium text-white shadow-sm hover:bg-violet-700"
                  >
                    <WandIcon />
                    Fix all spelling &amp; grammar
                  </button>
                )}
                {showAi &&
                  (signedIn && aiStatus && !aiStatus.available ? (
                    // AI isn't available with the site key for this user: they need their own key.
                    aiStatus.canAddKey && (
                      <Link
                        href={AI_KEY_ANCHOR}
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30 dark:hover:bg-emerald-500/20"
                      >
                        <span aria-hidden>✨</span>
                        Add your own key to use AI
                      </Link>
                    )
                  ) : signedIn ? (
                    <button
                      onClick={() => requestAiPolish(text)}
                      disabled={aiLoading}
                      aria-busy={aiLoading}
                      title="Rewrites your message in clear, natural English that follows Fiverr's rules. Sends your message to an AI service."
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-medium text-white shadow-sm hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-75"
                    >
                      {aiLoading ? (
                        <>
                          <SpinnerIcon />
                          Polishing…
                        </>
                      ) : (
                        <>
                          <span aria-hidden>✨</span>
                          Polish with AI
                        </>
                      )}
                    </button>
                  ) : (
                    <Link
                      href="/login?next=/"
                      onClick={() => {
                        // Bring the message back after signing in.
                        handOff(text);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30 dark:hover:bg-emerald-500/20"
                    >
                      <span aria-hidden>✨</span>
                      Sign in to use AI
                    </Link>
                  ))}
                {showAi && signedIn && <AiKeyBadge status={aiStatus} />}
              </div>
            )}
            {showAi && signedIn && !aiPolish && aiError && (
              <p role="alert" className="mt-2 text-xs leading-5 text-red-600 dark:text-red-400">
                {aiError}
                {aiErrorLink && (
                  <>
                    {" "}
                    <AddKeyLink>{aiErrorLink === "add" ? "Add your key" : "Open your account"}</AddKeyLink>
                  </>
                )}
              </p>
            )}
            {showAi && signedIn && !aiPolish && !aiError && (
              <p className="mt-1.5 text-[11px] leading-4 text-neutral-500">Polish with AI sends your message to an AI service.</p>
            )}
          </div>
        </div>

        {items.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto border-b border-neutral-200 px-5 py-3 dark:border-neutral-800">
            <FilterChip on={effectiveFilter === "all"} onClick={() => setFilter("all")}>
              All <span className="tabular-nums opacity-60">{items.length}</span>
            </FilterChip>
            {filterTones.map((s) => (
              <FilterChip key={s} on={effectiveFilter === s} onClick={() => setFilter(filter === s ? "all" : s)}>
                <span className={`h-2 w-2 rounded-full ${TONE[s].dot}`} />
                {s === "writing" ? "Writing" : TONE[s].label} <span className="tabular-nums opacity-60">{counts[s]}</span>
              </FilterChip>
            ))}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {verdict === "empty" && (
            <>
              <EmptyState icon={<ShieldIcon />} title="Nothing to check yet">
                Policy problems, spelling and grammar mistakes will be highlighted right inside your message.
              </EmptyState>
              <div className="-mt-6 flex justify-center pb-10">
                <button
                  onClick={() => setShowTemplates(true)}
                  onPointerEnter={() => void loadTemplateBrowser()}
                  onFocus={() => void loadTemplateBrowser()}
                  className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 hover:bg-emerald-50 dark:text-emerald-300 dark:ring-emerald-500/30 dark:hover:bg-emerald-500/10"
                >
                  <TemplateIcon />
                  Start from a template
                </button>
              </div>
            </>
          )}
          {text.trim() && items.length === 0 && (
            <EmptyState icon={<CheckCircleIcon />} title="No issues found" tone="good">
              This message follows Fiverr&apos;s communication rules.
            </EmptyState>
          )}
          {visible.length > 0 && (
            <ol ref={listRef} className="flex flex-col gap-2 p-3">
              {visible.map(({ it, i }) => (
                <IssueItem
                  key={it.key}
                  item={it}
                  n={i + 1}
                  active={active === i}
                  onSelect={() => pick(i)}
                  onReplace={(v) => replace(it, v)}
                  onIgnore={it.writing?.kind === "spelling" ? () => addToDictionary(it.match) : undefined}
                />
              ))}
            </ol>
          )}
        </div>
      </aside>

      {showTemplates && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/50 backdrop-blur-sm sm:items-center sm:p-6"
          onClick={() => setShowTemplates(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Message templates"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl dark:bg-neutral-900"
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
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

      {showVersions && (
        <VersionsPanel versions={versions} current={text} onRestore={restoreVersion} onClose={closeVersions} />
      )}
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
  n,
  active,
  onSelect,
  onReplace,
  onIgnore,
}: {
  item: Item;
  n: number;
  active: boolean;
  onSelect: () => void;
  onReplace: (v: string) => void;
  onIgnore?: () => void;
}) {
  const t = TONE[item.tone];
  const f = item.finding;
  const w = item.writing;
  const shown = item.match.trim() ? item.match : "␣".repeat(Math.min(item.match.length, 3));

  return (
    <li data-idx={n - 1}>
      <div
        role="button"
        tabIndex={0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onSelect();
          }
        }}
        className={`cursor-pointer rounded-xl border p-3 text-left outline-none transition focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
          active
            ? "border-neutral-300 bg-neutral-50 shadow-sm dark:border-neutral-600 dark:bg-neutral-800/70"
            : "border-transparent hover:border-neutral-200 hover:bg-neutral-50 dark:hover:border-neutral-700 dark:hover:bg-neutral-800/40"
        }`}
      >
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${t.num}`}>
            {n}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-semibold">“{shown}”</span>
              <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${t.pill}`}>
                {w ? (w.kind === "spelling" ? "Spelling" : "Grammar") : t.label}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-500">{f ? f.label : w!.label}</p>

            {f && (
              <>
                {active && <p className="mt-2 text-[13px] leading-5 text-neutral-700 dark:text-neutral-300">{f.reason}</p>}
                <div className="mt-2 flex gap-2 rounded-lg bg-emerald-50 px-2.5 py-2 text-[13px] leading-5 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <span className="mt-0.5 shrink-0">
                    <BulbIcon />
                  </span>
                  <span>{f.suggestion}</span>
                </div>
              </>
            )}

            {w && (
              <>
                {active && <p className="mt-1.5 text-[13px] leading-5 text-neutral-700 dark:text-neutral-300">{w.message}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {w.replacements.map((r) => (
                    <button
                      key={r}
                      onClick={(e) => {
                        e.stopPropagation();
                        onReplace(r);
                      }}
                      className="rounded-md bg-violet-600 px-2.5 py-1 text-[13px] font-medium text-white shadow-sm hover:bg-violet-700"
                    >
                      {r.trim() ? r : "Fix spacing"}
                    </button>
                  ))}
                  {onIgnore && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onIgnore();
                      }}
                      className="rounded-md px-2 py-1 text-[13px] text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
                    >
                      Add to dictionary
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

function ScoreRing({ score, color }: { score: number; color: string }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" className="stroke-neutral-100 dark:stroke-neutral-800" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * score) / 100}
          style={{ transition: "stroke-dashoffset .4s ease, stroke .4s ease" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="text-lg font-bold tabular-nums leading-none">{score}</span>
      </div>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  children,
  tone,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  tone?: "good";
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div
        className={`mb-3 grid h-11 w-11 place-items-center rounded-full ${
          tone === "good"
            ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"
            : "bg-neutral-100 text-neutral-400 dark:bg-neutral-800"
        }`}
      >
        {icon}
      </div>
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-[260px] text-sm text-neutral-500">{children}</p>
    </div>
  );
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
        on
          ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
          : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300"
      }`}
    >
      {children}
    </button>
  );
}

function ToolbarButton({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...p}
      className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] text-neutral-600 hover:bg-neutral-100 disabled:pointer-events-none disabled:opacity-40 dark:text-neutral-400 dark:hover:bg-neutral-800"
    >
      {children}
    </button>
  );
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition ${checked ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}
