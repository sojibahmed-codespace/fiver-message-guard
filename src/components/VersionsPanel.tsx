"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { wordDiff } from "@/lib/word-diff";
import { versionLabels, type Version, type VersionSource } from "@/hooks/useVersionHistory";
import { CheckIcon, CloseIcon, CopyIcon, RestoreIcon } from "./VersionHistory";

/* The Versions drawer and the word diff. Their own file, so pages load them only when opened. */

/** `after` shown against `before`: removed words red with strike-through, added words green. */
export function DiffText({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => wordDiff(before, after), [before, after]);
  return (
    <>
      {parts.map((p, i) =>
        p.type === "same" ? (
          <span key={i}>{p.text}</span>
        ) : p.type === "del" ? (
          <del
            key={i}
            className={`rounded-[3px] bg-red-50 text-red-600/90 decoration-red-400 dark:bg-red-500/15 dark:text-red-300 ${
              parts[i + 1]?.type === "add" ? "mr-0.5" : ""
            }`}
          >
            {p.text}
          </del>
        ) : (
          <ins
            key={i}
            className="rounded-[3px] bg-emerald-100 text-emerald-900 no-underline shadow-[inset_0_-2px_0_0_rgb(16_185_129)] dark:bg-emerald-500/20 dark:text-emerald-100"
          >
            {p.text}
          </ins>
        ),
      )}
    </>
  );
}

export function DiffLegend({ removed, added }: { removed: string; added: string }) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-500">
      <span className="flex items-center gap-1.5">
        <del className="rounded-[3px] bg-red-50 px-1 text-red-600 dark:bg-red-500/15 dark:text-red-300">abc</del>
        {removed}
      </span>
      <span className="flex items-center gap-1.5">
        <ins className="rounded-[3px] bg-emerald-100 px-1 text-emerald-900 no-underline dark:bg-emerald-500/20 dark:text-emerald-200">abc</ins>
        {added}
      </span>
    </p>
  );
}

export function timeAgo(at: number, now: number): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const words = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** How many separate edits turn `a` into `b`. */
const changeCount = (a: string, b: string) => {
  const parts = wordDiff(a, b);
  return parts.filter((p, i) => p.type !== "same" && !(p.type === "add" && parts[i - 1]?.type === "del")).length;
};

/** Icon, colors and one-line explanation for each kind of version. */
const KIND: Record<VersionSource, { dot: string; hint: string; icon: React.ReactNode }> = {
  original: { dot: "bg-neutral-800 text-white dark:bg-white dark:text-neutral-900", hint: "What you first wrote", icon: <FlagIcon /> },
  manual: { dot: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300", hint: "Saved before a change replaced it", icon: <PenIcon /> },
  polish: { dot: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300", hint: "Written by Polish with AI", icon: <SparkIcon /> },
  "fix-all": { dot: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300", hint: "After fixing spelling & grammar", icon: <WandIcon /> },
  template: { dot: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300", hint: "From a template", icon: <DocIcon /> },
  reply: { dot: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300", hint: "Written by the reply assistant", icon: <SparkIcon /> },
};

type Compare = "now" | "previous" | "first";

/**
 * Drawer (desktop) / bottom sheet (phone) with the version timeline, newest first.
 * Pick a version to see what's different (from your text now, the version before it, or the
 * first one), then restore or copy it. Arrow keys move through the list.
 */
export function VersionsPanel({
  versions,
  current,
  onRestore,
  onClose,
}: {
  versions: Version[];
  /** The text in the editor now. */
  current: string;
  onRestore: (v: Version, label: string) => void;
  onClose: () => void;
}) {
  const labels = useMemo(() => versionLabels(versions), [versions]);
  const newestFirst = useMemo(() => [...versions].reverse(), [versions]);
  const first = versions[0];
  const [openId, setOpenId] = useState<string | null>(() => newestFirst.find((v) => v.text !== current)?.id ?? newestFirst[0]?.id ?? null);
  const [compare, setCompare] = useState<Compare>("now");
  const [showFull, setShowFull] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [leaving, setLeaving] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);

  const leave = useCallback((done: () => void) => {
    setLeaving(true);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(done, reduce ? 0 : 220);
  }, []);
  const close = useCallback(() => leave(onClose), [leave, onClose]);

  const move = useCallback(
    (step: number) => {
      const i = newestFirst.findIndex((v) => v.id === openId);
      const next = newestFirst[Math.min(newestFirst.length - 1, Math.max(0, (i < 0 ? -1 : i) + step))];
      if (!next) return;
      setOpenId(next.id);
      requestAnimationFrame(() => listRef.current?.querySelector(`[data-vid="${next.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    },
    [newestFirst, openId],
  );

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        move(e.key === "ArrowDown" ? 1 : -1);
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [close, move]);

  async function copy(v: Version) {
    try {
      await navigator.clipboard.writeText(v.text);
      setCopiedId(v.id);
      setTimeout(() => setCopiedId((id) => (id === v.id ? null : id)), 1500);
    } catch {}
  }

  const firstName = first?.source === "original" ? "Original" : "First";
  const currentSaved = versions.some((v) => v.text === current);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end bg-neutral-950/40 backdrop-blur-[2px] sm:items-stretch sm:justify-end ${leaving ? "animate-fade-out" : "animate-fade-in"}`}
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Version history"
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:h-full sm:max-h-none sm:w-[520px] sm:rounded-l-3xl sm:rounded-tr-none dark:bg-neutral-900 ${
          leaving ? "animate-sheet-out sm:animate-drawer-out" : "animate-sheet-in sm:animate-drawer-in"
        }`}
      >
        {/* Header */}
        <div className="bg-[radial-gradient(80%_160%_at_90%_0%,#0f766e_0%,#064e3b_70%)] px-5 pb-4 pt-3 text-white sm:px-6 sm:pt-5">
          <span aria-hidden className="mx-auto mb-3 block h-1 w-10 rounded-full bg-white/30 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight">Version history</h2>
              <p className="mt-0.5 text-[13px] text-emerald-100/80">
                {versions.length} saved version{versions.length === 1 ? "" : "s"} · kept in this browser only
              </p>
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-emerald-100/80 transition hover:bg-white/10 hover:text-white"
            >
              <CloseIcon />
            </button>
          </div>
          {/* What to compare against */}
          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px]">
            <span className="text-emerald-100/75">Compare with</span>
            <div className="flex w-full rounded-xl bg-black/20 p-0.5 sm:inline-flex sm:w-auto" role="radiogroup" aria-label="Compare with">
              {([
                ["now", "Your text now"],
                ["previous", "Version before"],
                ["first", firstName],
              ] as const).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={compare === v}
                  onClick={() => setCompare(v)}
                  className={`min-w-0 flex-1 truncate whitespace-nowrap rounded-[10px] px-2.5 py-1 font-medium transition sm:flex-none ${
                    compare === v ? "bg-white text-emerald-900 shadow-sm" : "text-emerald-50/85 hover:text-white"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Timeline */}
        <ol ref={listRef} className="stagger min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {!currentSaved && current.trim() && (
            <li className="relative pb-3 pl-11" style={{ "--i": 0 } as React.CSSProperties}>
              <span aria-hidden className="absolute bottom-0 left-[15px] top-8 w-px bg-neutral-200 dark:bg-neutral-800" />
              <span className="absolute left-0 top-0.5 grid h-8 w-8 place-items-center rounded-full bg-emerald-600 text-white ring-4 ring-emerald-100 dark:ring-emerald-500/20">
                <DotIcon />
              </span>
              <p className="pt-1.5 text-sm font-semibold">Your text now</p>
              <p className="text-xs text-neutral-500">Not saved as a version yet. It&apos;s saved when you restore another one.</p>
            </li>
          )}
          {newestFirst.map((v, idx) => {
            const label = labels.get(v.id) ?? "";
            const kind = KIND[v.source];
            const isCurrent = v.text === current;
            const open = openId === v.id;
            const prev = versions[versions.length - 2 - idx];
            const last = idx === newestFirst.length - 1;
            return (
              <li key={v.id} data-vid={v.id} className="relative pb-3 pl-11" style={{ "--i": idx + 1 } as React.CSSProperties}>
                {!last && <span aria-hidden className="absolute bottom-0 left-[15px] top-8 w-px bg-neutral-200 dark:bg-neutral-800" />}
                <span title={kind.hint} className={`absolute left-0 top-0.5 grid h-8 w-8 place-items-center rounded-full ${kind.dot}`}>
                  {kind.icon}
                </span>
                <div
                  className={`rounded-2xl transition ${
                    open
                      ? "bg-white shadow-[0_8px_30px_-12px_rgba(0,0,0,0.22)] ring-1 ring-black/[0.06] dark:bg-neutral-800/70 dark:ring-white/10"
                      : "hover:bg-neutral-50 dark:hover:bg-neutral-800/40"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenId(open ? null : v.id);
                      setShowFull(false);
                    }}
                    aria-expanded={open}
                    className="block w-full rounded-2xl px-3.5 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-semibold">{label}</span>
                        {isCurrent && (
                          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">
                            In editor
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-neutral-400">{timeAgo(v.createdAt, now)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-neutral-500">
                      <span>{words(v.text)} words</span>
                      {prev && <WordDelta n={words(v.text) - words(prev.text)} />}
                    </span>
                    {!open && <span className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-neutral-600 dark:text-neutral-400">{v.text}</span>}
                  </button>

                  {open && (
                    <VersionDetail
                      v={v}
                      label={label}
                      against={compare === "now" ? current : compare === "previous" ? (prev?.text ?? null) : first && v.id !== first.id ? first.text : null}
                      againstName={compare === "now" ? "your text now" : compare === "previous" ? "the version before" : `the ${firstName.toLowerCase()}`}
                      isCurrent={isCurrent}
                      showFull={showFull}
                      setShowFull={setShowFull}
                      copied={copiedId === v.id}
                      onCopy={() => copy(v)}
                      onRestore={() => leave(() => onRestore(v, label))}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <p className="hidden border-t border-neutral-100 px-6 py-2.5 text-[11px] text-neutral-400 sm:block dark:border-neutral-800">
          <kbd className="rounded border border-neutral-200 px-1 dark:border-neutral-700">↑</kbd>{" "}
          <kbd className="rounded border border-neutral-200 px-1 dark:border-neutral-700">↓</kbd> move ·{" "}
          <kbd className="rounded border border-neutral-200 px-1 dark:border-neutral-700">Esc</kbd> close · Restoring keeps your current text as a version,
          and you can undo it.
        </p>
      </div>
    </div>
  );
}

function VersionDetail({
  v,
  label,
  against,
  againstName,
  isCurrent,
  showFull,
  setShowFull,
  copied,
  onCopy,
  onRestore,
}: {
  v: Version;
  label: string;
  /** Text to compare with; null = nothing to compare (e.g. the first version vs. itself). */
  against: string | null;
  againstName: string;
  isCurrent: boolean;
  showFull: boolean;
  setShowFull: (b: boolean) => void;
  copied: boolean;
  onCopy: () => void;
  onRestore: () => void;
}) {
  const same = against === null || against === v.text;
  const changes = useMemo(() => (same ? 0 : changeCount(against!, v.text)), [same, against, v.text]);
  const full = showFull || same;
  return (
    <div className="animate-fade-in px-3.5 pb-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs text-neutral-500">
          {same
            ? against === null
              ? "Nothing to compare with."
              : `Same as ${againstName}.`
            : `${changes} change${changes === 1 ? "" : "s"} from ${againstName}`}
        </p>
        {!same && (
          <button type="button" onClick={() => setShowFull(!showFull)} className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
            {showFull ? "Show changes" : "Show full text"}
          </button>
        )}
      </div>
      <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-neutral-50 px-3.5 py-3 text-sm leading-6 text-neutral-800 ring-1 ring-inset ring-neutral-100 dark:bg-neutral-950 dark:text-neutral-200 dark:ring-neutral-800">
        {full ? v.text : <DiffText before={against!} after={v.text} />}
      </div>
      {!full && <div className="mt-1.5"><DiffLegend removed={`only in ${againstName}`} added={`only in ${label}`} /></div>}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={onRestore}
          disabled={isCurrent}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-default disabled:bg-neutral-200 disabled:text-neutral-500 disabled:shadow-none dark:disabled:bg-neutral-800"
        >
          {isCurrent ? <CheckIcon /> : <RestoreIcon />}
          {isCurrent ? "In your editor" : "Restore this version"}
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-neutral-700 ring-1 ring-inset ring-neutral-200 transition hover:bg-neutral-50 active:scale-[0.98] dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800"
        >
          <span key={String(copied)} className="inline-flex animate-fade-in items-center gap-1.5">
            {copied ? <CheckIcon /> : <CopyIcon />}
            {copied ? "Copied" : "Copy"}
          </span>
        </button>
      </div>
    </div>
  );
}

function WordDelta({ n }: { n: number }) {
  if (!n) return <span className="text-neutral-400">· same length</span>;
  return (
    <span className={n > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}>
      · {n > 0 ? "+" : "−"}
      {Math.abs(n)} word{Math.abs(n) === 1 ? "" : "s"}
    </span>
  );
}

function I({ children }: { children: React.ReactNode }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}
function FlagIcon() {
  return <I><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></I>;
}
function PenIcon() {
  return <I><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></I>;
}
function SparkIcon() {
  return <I><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /></I>;
}
function WandIcon() {
  return <I><path d="m15 4 5 5L9 20H4v-5z" /><path d="M13 6l5 5" /></I>;
}
function DocIcon() {
  return <I><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></I>;
}
function DotIcon() {
  return <I><circle cx="12" cy="12" r="3" fill="currentColor" /></I>;
}
