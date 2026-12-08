"use client";

import { Fragment, useMemo, useState } from "react";
import { analyzeMessage, type PolicyConfig } from "@/lib/analyzer";
import { wordDiff } from "@/lib/word-diff";
import { AddKeyLink, PolicyStatus, RatingButtons } from "@/components/AiShared";
import { TONE } from "./checker-styles";
import { BulbIcon, CheckIcon, CloseIcon, RetryIcon, SpinnerIcon } from "./checker-icons";

/* The "Polish with AI" result panel. Its own file so the checker loads it only when needed. */

export /** A "Polish with AI" answer from /api/ai/polish. */
type AiPolish = {
  id: number;
  /** The message that was sent to the AI. */
  original: string;
  text: string;
  notes: string;
  /** Site AI uses left today; null = no daily limit (admins, or the user's own key). */
  remaining: number | null;
  /** Which key wrote it. */
  keySource: "site" | "user";
  /** The user's own key failed, so the site AI wrote it. */
  fellBack: boolean;
  rating: 0 | 1 | -1;
};

/** The suggestion split into text both versions share and the AI's changes (each one can be chosen or not). */
type Piece = { kind: "same"; text: string } | { kind: "change"; id: number; before: string; after: string };

function toPieces(before: string, after: string): Piece[] {
  const out: Piece[] = [];
  const parts = wordDiff(before, after);
  let id = 0;
  const change = (b: string, a: string) => {
    // Spaces both sides share stay outside the change, so only words are highlighted.
    const lead = b && a ? (/^\s*/.exec(b)![0] === /^\s*/.exec(a)![0] ? /^\s*/.exec(b)![0] : "") : "";
    const tail = b && a ? (/\s*$/.exec(b)![0] === /\s*$/.exec(a)![0] ? /\s*$/.exec(b)![0] : "") : "";
    const cut = (t: string) => t.slice(lead.length, t.length - tail.length);
    if (lead) out.push({ kind: "same", text: lead });
    out.push({ kind: "change", id: id++, before: b && a ? cut(b) : b, after: b && a ? cut(a) : a });
    if (tail) out.push({ kind: "same", text: tail });
  };
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.type === "same") out.push({ kind: "same", text: p.text });
    else if (p.type === "del" && parts[i + 1]?.type === "add") {
      change(p.text, parts[i + 1].text);
      i++;
    } else change(p.type === "del" ? p.text : "", p.type === "add" ? p.text : "");
  }
  return out;
}

const compose = (pieces: Piece[], off: Set<number>) =>
  pieces.map((p) => (p.kind === "same" ? p.text : off.has(p.id) ? p.before : p.after)).join("");

/** Shows a line break or spaces-only change so it can still be seen and clicked. */
const visible = (s: string) => (s.trim() ? s : s.includes("\n") ? "↵" : "␣");

/** Text with the checker's policy findings highlighted (read-only). */
function MarkedText({ text, customWords, policyConfig }: { text: string; customWords: string[]; policyConfig: PolicyConfig }) {
  const { segments } = useMemo(() => analyzeMessage(text, customWords, policyConfig), [text, customWords, policyConfig]);
  return (
    <>
      {segments.map((s, i) =>
        s.finding ? (
          <mark key={i} title={s.finding.label} className={`rounded-[3px] text-inherit ${TONE[s.finding.severity].mark}`}>
            {s.text}
          </mark>
        ) : (
          <Fragment key={i}>{s.text}</Fragment>
        ),
      )}
    </>
  );
}

export default function AiPolishPanel({
  panelRef,
  polish,
  error,
  errorLink = null,
  loading,
  customWords,
  policyConfig,
  onAccept,
  onRetry,
  onDismiss,
  onRate,
}: {
  panelRef: React.RefObject<HTMLDivElement | null>;
  polish: AiPolish;
  error: string | null;
  /** The error links to the account page: "add" your own key, or "check" it. */
  errorLink?: "add" | "check" | null;
  loading: boolean;
  customWords: string[];
  policyConfig: PolicyConfig;
  /** Called with the text to use: the whole suggestion, or only the chosen changes. */
  onAccept: (text: string) => void;
  onRetry: () => void;
  onDismiss: () => void;
  onRate: (rating: 1 | -1) => void;
}) {
  const [view, setView] = useState<"choose" | "preview">("choose");
  const pieces = useMemo(() => toPieces(polish.original, polish.text), [polish.original, polish.text]);
  const changeIds = useMemo(() => pieces.flatMap((p) => (p.kind === "change" ? [p.id] : [])), [pieces]);
  // Changes the user turned off (empty = the AI's whole suggestion).
  const [off, setOff] = useState<Set<number>>(() => new Set());
  const total = changeIds.length;
  const chosen = total - off.size;
  const result = useMemo(() => compose(pieces, off), [pieces, off]);

  const toggle = (id: number) =>
    setOff((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const acceptLabel = chosen === total ? "Use suggestion" : chosen === 0 ? "No changes chosen" : `Apply ${chosen} change${chosen > 1 ? "s" : ""}`;

  return (
    <div
      ref={panelRef}
      aria-label="AI suggestion"
      role="region"
      className="animate-pop-in scroll-mt-4 overflow-hidden rounded-[20px] bg-white shadow-[0_10px_40px_-12px_rgba(0,0,0,0.18)] ring-1 ring-emerald-200 dark:bg-neutral-900 dark:ring-emerald-500/30"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-[radial-gradient(80%_160%_at_90%_0%,#0f766e_0%,#064e3b_70%)] px-5 py-3 text-white">
        <p className="flex items-center gap-2 text-[15px] font-semibold">
          <span aria-hidden>✨</span>
          AI suggestion
        </p>
        <div className="flex items-center gap-3">
          {polish.keySource === "user" ? (
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ring-white/25">Your key</span>
          ) : (
            <span className="text-xs text-emerald-100/80">
              {polish.remaining === null ? "Site AI · no daily limit" : `Site AI · ${polish.remaining} left today`}
            </span>
          )}
          <button
            onClick={onDismiss}
            aria-label="Close suggestion"
            className="-mr-2 grid h-8 w-8 place-items-center rounded-lg text-emerald-100/80 transition hover:bg-white/10 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      {/* Tabs + choose all / none */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <div className="flex gap-5 text-sm" role="tablist" aria-label="Suggestion view">
          {([
            ["choose", total ? `Choose changes` : "Suggestion"],
            ["preview", "Preview"],
          ] as const).map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`-mb-px border-b-2 pb-2 transition ${
                view === v
                  ? "border-emerald-600 font-semibold text-emerald-800 dark:text-emerald-400"
                  : "border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        {total > 0 && (
          <div className="flex items-center gap-3 pb-2 text-[13px]">
            <span className="tabular-nums text-neutral-500">
              <span className="font-semibold text-neutral-900 dark:text-white">{chosen}</span> of {total} chosen
            </span>
            <button
              type="button"
              onClick={() => setOff(chosen === total ? new Set(changeIds) : new Set())}
              className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              {chosen === total ? "Unchoose all" : "Choose all"}
            </button>
          </div>
        )}
      </div>

      <div className="px-5 pb-3 pt-3">
        {view === "choose" ? (
          <>
            <div className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-neutral-50 px-4 py-3.5 text-[15px] leading-8 text-neutral-800 ring-1 ring-inset ring-neutral-100 dark:bg-neutral-950 dark:text-neutral-200 dark:ring-neutral-800">
              {total === 0 ? (
                <span className="text-neutral-500">The AI didn&apos;t change anything. Your message already reads well.</span>
              ) : (
                pieces.map((p, i) =>
                  p.kind === "same" ? (
                    <Fragment key={i}>{p.text}</Fragment>
                  ) : (
                    <ChangeChip key={i} piece={p} on={!off.has(p.id)} onToggle={() => toggle(p.id)} />
                  ),
                )
              )}
            </div>
            {total > 0 && (
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
                <span>Click a change to choose or unchoose it.</span>
                <span className="flex items-center gap-1.5">
                  <span className="rounded bg-emerald-100 px-1 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">new</span> chosen
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="rounded px-1 text-neutral-600 underline decoration-dashed decoration-neutral-400 underline-offset-4 ring-1 ring-inset ring-neutral-200 dark:text-neutral-300 dark:ring-neutral-700">
                    yours
                  </span>{" "}
                  kept
                </span>
              </p>
            )}
          </>
        ) : (
          <div className="max-h-80 animate-fade-in overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-emerald-50/50 px-4 py-3.5 text-[15px] leading-7 text-neutral-900 ring-1 ring-inset ring-emerald-100 dark:bg-emerald-500/5 dark:text-neutral-100 dark:ring-emerald-500/20">
            <MarkedText text={result} customWords={customWords} policyConfig={policyConfig} />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 px-5 pb-4">
        <PolicyStatus text={result} customWords={customWords} policyConfig={policyConfig} />
        {polish.notes && (
          <div className="flex gap-2 rounded-xl bg-neutral-50 px-3 py-2 text-[13px] leading-5 text-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300">
            <span className="mt-0.5 shrink-0 text-neutral-400">
              <BulbIcon />
            </span>
            <span>{polish.notes}</span>
          </div>
        )}
        {polish.fellBack && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-[13px] leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            Your own key didn&apos;t work, so the site AI wrote this. <AddKeyLink>Check your key</AddKeyLink>
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] leading-5 text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {error}
            {errorLink && (
              <>
                {" "}
                <AddKeyLink>{errorLink === "add" ? "Add your key" : "Open your account"}</AddKeyLink>
              </>
            )}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 px-5 py-3.5 dark:border-neutral-800">
        <button
          onClick={() => onAccept(result)}
          disabled={total > 0 && chosen === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:shadow-none dark:disabled:bg-neutral-700"
        >
          <CheckIcon />
          <span key={acceptLabel} className="animate-fade-in">
            {acceptLabel}
          </span>
        </button>
        <button
          onClick={onRetry}
          disabled={loading}
          aria-busy={loading}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-neutral-700 ring-1 ring-inset ring-neutral-200 transition hover:bg-neutral-50 active:scale-[0.97] disabled:cursor-wait disabled:opacity-60 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800"
        >
          {loading ? <SpinnerIcon /> : <RetryIcon />}
          {loading ? "Trying…" : "Try again"}
        </button>
        <button
          onClick={onDismiss}
          className="rounded-xl px-3 py-2.5 text-sm text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
        >
          Keep mine
        </button>
        <div className="ml-auto">
          <RatingButtons rating={polish.rating} onRate={onRate} />
        </div>
      </div>

      <p className="border-t border-neutral-100 bg-neutral-50/60 px-5 py-2 text-[11px] leading-4 text-neutral-500 dark:border-neutral-800 dark:bg-neutral-950/30">
        Your message is sent to an AI service to write this suggestion.
      </p>
    </div>
  );
}

/** One AI change. Chosen: the old words struck through, the new words in green. Unchosen: your words, dashed. */
function ChangeChip({ piece, on, onToggle }: { piece: Extract<Piece, { kind: "change" }>; on: boolean; onToggle: () => void }) {
  const what = piece.before.trim() && piece.after.trim() ? `“${piece.before.trim()}” → “${piece.after.trim()}”` : piece.after.trim() ? `add “${piece.after.trim()}”` : `remove “${piece.before.trim()}”`;
  return (
    // A span, not a <button>: buttons don't wrap across lines like text does.
    <span
      role="button"
      tabIndex={0}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggle();
        }
      }}
      aria-pressed={on}
      title={on ? `Chosen: ${what}. Click to keep your words.` : `Kept yours. Click to use the AI's words: ${what}.`}
      className={`cursor-pointer rounded-md px-0.5 py-0.5 text-left transition-all duration-200 [box-decoration-break:clone] [-webkit-box-decoration-break:clone] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        on ? "hover:bg-emerald-50 dark:hover:bg-emerald-500/10" : "ring-1 ring-inset ring-neutral-200 hover:bg-white hover:ring-emerald-300 dark:ring-neutral-700 dark:hover:bg-neutral-900"
      }`}
    >
      {on ? (
        <>
          {piece.before && (
            <del className="mr-0.5 rounded bg-red-50 px-0.5 text-red-500/80 decoration-red-400/70 dark:bg-red-500/10 dark:text-red-300/70">
              {visible(piece.before)}
            </del>
          )}
          {piece.after && (
            <ins className="rounded bg-emerald-100 px-0.5 font-medium text-emerald-900 no-underline shadow-[inset_0_-2px_0_0_rgb(16_185_129)] dark:bg-emerald-500/20 dark:text-emerald-100">
              {visible(piece.after)}
            </ins>
          )}
        </>
      ) : piece.before ? (
        <span className="text-neutral-600 underline decoration-neutral-400 decoration-dashed underline-offset-4 dark:text-neutral-300">{visible(piece.before)}</span>
      ) : (
        <span className="px-0.5 text-[12px] text-neutral-400 line-through decoration-neutral-300">{visible(piece.after)}</span>
      )}
    </span>
  );
}
