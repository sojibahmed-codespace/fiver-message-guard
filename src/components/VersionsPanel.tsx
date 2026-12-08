"use client";

import { useEffect, useMemo, useState } from "react";
import { wordDiff } from "@/lib/word-diff";
import { versionLabels, type Version } from "@/hooks/useVersionHistory";
import { CheckIcon, CloseIcon, CompareIcon, CopyIcon, RestoreIcon } from "./VersionHistory";

/* The Versions panel and the word diff. Their own file, so pages load them only when opened. */

const SMALL =
  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-neutral-700 ring-1 ring-inset ring-neutral-200 hover:bg-neutral-100 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800";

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
            className={`rounded-[3px] bg-red-50 text-red-700 decoration-red-400 dark:bg-red-500/15 dark:text-red-300 ${
              parts[i + 1]?.type === "add" ? "mr-0.5" : ""
            }`}
          >
            {p.text}
          </del>
        ) : (
          <ins key={i} className="rounded-[3px] bg-emerald-100 text-emerald-800 no-underline dark:bg-emerald-500/20 dark:text-emerald-200">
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
        <del className="rounded-[3px] bg-red-50 px-1 text-red-700 dark:bg-red-500/15 dark:text-red-300">abc</del>
        {removed}
      </span>
      <span className="flex items-center gap-1.5">
        <ins className="rounded-[3px] bg-emerald-100 px-1 text-emerald-800 no-underline dark:bg-emerald-500/20 dark:text-emerald-200">abc</ins>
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

/** Side panel (desktop) / bottom sheet (mobile) listing versions newest first, with a diff and Restore. */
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
  const [openId, setOpenId] = useState<string | null>(() => newestFirst.find((v) => v.text !== current)?.id ?? null);
  const [base, setBase] = useState<"current" | "first">("current");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const firstName = first?.source === "original" ? "original" : "first version";

  async function copy(v: Version) {
    try {
      await navigator.clipboard.writeText(v.text);
      setCopiedId(v.id);
      setTimeout(() => setCopiedId((id) => (id === v.id ? null : id)), 1500);
    } catch {}
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-neutral-950/40 backdrop-blur-[2px] sm:items-stretch sm:justify-end" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Versions"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-full sm:max-h-none sm:w-[460px] sm:rounded-none sm:border-l sm:border-neutral-200 dark:bg-neutral-900 sm:dark:border-neutral-800"
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5 dark:border-neutral-800">
          <div>
            <p className="font-semibold">Versions</p>
            <p className="text-xs text-neutral-500">Saved in this browser only. Restoring keeps your current text as a version.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <CloseIcon />
          </button>
        </div>

        <ol className="min-h-0 flex-1 overflow-y-auto p-3">
          {newestFirst.map((v) => {
            const label = labels.get(v.id) ?? "";
            const isCurrent = v.text === current;
            const open = openId === v.id;
            const against = base === "first" && first && v.id !== first.id ? first.text : current;
            const againstName = base === "first" && first && v.id !== first.id ? `the ${firstName}` : "your current text";
            return (
              <li key={v.id} className="mb-1.5">
                <div
                  className={`rounded-xl border transition ${
                    open
                      ? "border-neutral-300 bg-neutral-50 shadow-sm dark:border-neutral-600 dark:bg-neutral-800/70"
                      : "border-transparent hover:border-neutral-200 hover:bg-neutral-50 dark:hover:border-neutral-700 dark:hover:bg-neutral-800/40"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenId(open ? null : v.id)}
                    aria-expanded={open}
                    className="block w-full px-3 py-2.5 text-left"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-semibold">{label}</span>
                        {isCurrent && (
                          <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30">
                            Current
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-neutral-500">{timeAgo(v.createdAt, now)}</span>
                    </span>
                    {!open && <span className="mt-1 line-clamp-2 text-[13px] leading-5 text-neutral-600 dark:text-neutral-400">{v.text}</span>}
                  </button>

                  {open && (
                    <div className="flex flex-col gap-2 px-3 pb-3">
                      {isCurrent && base === "current" ? (
                        <p className="text-[11px] text-neutral-500">This is the text in your editor now.</p>
                      ) : (
                        <DiffLegend removed={`only in ${againstName}`} added="only in this version" />
                      )}
                      <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-white px-3 py-2.5 text-sm leading-6 text-neutral-800 ring-1 ring-inset ring-neutral-200 dark:bg-neutral-950 dark:text-neutral-200 dark:ring-neutral-700">
                        <DiffText before={against} after={v.text} />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onRestore(v, label)}
                          disabled={isCurrent}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[13px] font-medium text-white shadow-sm hover:bg-emerald-700 disabled:cursor-default disabled:opacity-40"
                        >
                          <RestoreIcon />
                          Restore
                        </button>
                        <button type="button" onClick={() => copy(v)} className={SMALL}>
                          {copiedId === v.id ? <CheckIcon /> : <CopyIcon />}
                          {copiedId === v.id ? "Copied" : "Copy"}
                        </button>
                        {first && v.id !== first.id && (
                          <button
                            type="button"
                            onClick={() => setBase(base === "first" ? "current" : "first")}
                            aria-pressed={base === "first"}
                            className={`${SMALL} ${base === "first" ? "bg-neutral-200 dark:bg-neutral-700" : ""}`}
                          >
                            <CompareIcon />
                            {base === "first" ? "Compare with current" : `Compare with ${firstName}`}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
