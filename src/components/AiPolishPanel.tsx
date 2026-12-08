"use client";

import { Fragment, useMemo, useState } from "react";
import { analyzeMessage, type PolicyConfig } from "@/lib/analyzer";
import { AddKeyLink, PolicyStatus, RatingButtons } from "@/components/AiShared";
import { DiffLegend, DiffText } from "@/components/VersionsPanel";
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
  onAccept: () => void;
  onRetry: () => void;
  onDismiss: () => void;
  onRate: (rating: 1 | -1) => void;
}) {
  const [view, setView] = useState<"changes" | "clean">("changes");
  return (
    <div
      ref={panelRef}
      aria-label="AI suggestion"
      role="region"
      className="scroll-mt-4 overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm dark:border-emerald-500/30 dark:bg-neutral-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden>✨</span>
          AI suggestion
        </p>
        <div className="flex items-center gap-3">
          {polish.keySource === "user" ? (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
              Your key
            </span>
          ) : (
            <span className="text-xs text-neutral-500">
              {polish.remaining === null ? "Site AI · no daily limit (admin)" : `Site AI · uses left today: ${polish.remaining}`}
            </span>
          )}
          <button
            onClick={onDismiss}
            aria-label="Close suggestion"
            className="-mr-1.5 grid h-7 w-7 place-items-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 text-[13px] dark:bg-neutral-800" role="tablist" aria-label="Suggestion view">
          {([
            ["changes", "Show changes"],
            ["clean", "Clean view"],
          ] as const).map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1 font-medium transition ${
                view === v
                  ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white"
                  : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
              }`}
            >
              {l}
            </button>
          ))}
        </div>
        {view === "changes" && <DiffLegend removed="removed" added="added" />}
      </div>

      {view === "changes" ? (
        <div className="p-4 pb-3">
          <div className="max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-neutral-50 px-3.5 py-3 text-sm leading-6 text-neutral-800 ring-1 ring-inset ring-neutral-200 dark:bg-neutral-800/60 dark:text-neutral-200 dark:ring-neutral-700">
            <DiffText before={polish.original} after={polish.text} />
          </div>
        </div>
      ) : (
        <div className="grid gap-3 p-4 pb-3 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-neutral-500">Original</p>
            <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-neutral-50 px-3.5 py-3 text-sm leading-6 text-neutral-600 dark:bg-neutral-800/60 dark:text-neutral-400">
              <MarkedText text={polish.original} customWords={customWords} policyConfig={policyConfig} />
            </div>
          </div>
          <div className="min-w-0">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-emerald-700 dark:text-emerald-400">Suggestion</p>
            <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-emerald-50/60 px-3.5 py-3 text-sm leading-6 text-neutral-900 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/5 dark:text-neutral-100 dark:ring-emerald-500/25">
              <MarkedText text={polish.text} customWords={customWords} policyConfig={policyConfig} />
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 px-4 pb-4">
        <PolicyStatus text={polish.text} customWords={customWords} policyConfig={policyConfig} />
        {polish.notes && (
          <div className="flex gap-2 rounded-lg bg-neutral-50 px-3 py-2 text-[13px] leading-5 text-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300">
            <span className="mt-0.5 shrink-0 text-neutral-400">
              <BulbIcon />
            </span>
            <span>{polish.notes}</span>
          </div>
        )}
        {polish.fellBack && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            Your own key didn&apos;t work, so the site AI wrote this. <AddKeyLink>Check your key</AddKeyLink>
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[13px] leading-5 text-red-700 dark:bg-red-500/10 dark:text-red-300">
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

      <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-800">
        <button
          onClick={onAccept}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700"
        >
          <CheckIcon />
          Accept
        </button>
        <button
          onClick={onRetry}
          disabled={loading}
          aria-busy={loading}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 ring-1 ring-inset ring-neutral-200 hover:bg-neutral-50 disabled:cursor-wait disabled:opacity-60 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800"
        >
          {loading ? <SpinnerIcon /> : <RetryIcon />}
          {loading ? "Trying…" : "Try again"}
        </button>
        <button
          onClick={onDismiss}
          className="rounded-lg px-3 py-2 text-sm text-neutral-500 hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
        >
          Dismiss
        </button>
        <div className="ml-auto">
          <RatingButtons rating={polish.rating} onRate={onRate} />
        </div>
      </div>

      <p className="border-t border-neutral-200 bg-neutral-50/60 px-4 py-2 text-[11px] leading-4 text-neutral-500 dark:border-neutral-800 dark:bg-neutral-950/30">
        Your message is sent to an AI service to write this suggestion.
      </p>
    </div>
  );
}
