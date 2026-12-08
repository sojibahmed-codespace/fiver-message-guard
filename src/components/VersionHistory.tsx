"use client";

import { useEffect } from "react";

/** Version history UI shared by the checker and the reply assistant. Everything stays in the browser. */

/** "Versions" toolbar button with a count badge. */
export function VersionsButton({ count, onClick, className = "" }: { count: number; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Version history (${count})`}
      title="See and restore earlier versions"
      className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[13px] text-neutral-500 transition hover:text-neutral-900 sm:px-2 dark:hover:text-white ${className}`}
    >
      <HistoryIcon />
      <span className="hidden sm:inline">History</span>
      <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-neutral-100 px-1 text-[11px] font-semibold tabular-nums text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
        {count}
      </span>
    </button>
  );
}

/** Small bar at the bottom of the screen: "Polished version applied · Undo". Hides itself after 8 seconds. */
export function UndoToast({ message, onUndo, onClose }: { message: string; onUndo: () => void; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 8000);
    return () => clearTimeout(t);
  }, [message, onClose]);
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-[calc(100%-2rem)] max-w-md items-center gap-3 rounded-xl bg-neutral-900 px-4 py-2.5 text-sm text-white shadow-xl dark:bg-neutral-100 dark:text-neutral-900"
    >
      <CheckIcon />
      <span className="min-w-0 flex-1 truncate">{message}</span>
      <button
        type="button"
        onClick={onUndo}
        className="shrink-0 rounded-md px-2 py-1 font-semibold text-emerald-300 hover:bg-white/10 dark:text-emerald-700 dark:hover:bg-black/5"
      >
        Undo
      </button>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="-mr-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-md text-neutral-400 hover:bg-white/10 hover:text-white dark:hover:bg-black/5 dark:hover:text-neutral-900"
      >
        <CloseIcon />
      </button>
    </div>
  );
}

/** Ctrl/Cmd+Z outside a text field runs `onUndo` (inside the editor the browser's own undo works). */
export function useUndoShortcut(onUndo: (() => void) | null) {
  useEffect(() => {
    if (!onUndo) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable)) return;
      e.preventDefault();
      onUndo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onUndo]);
}

const I = (d: React.ReactNode, size = 14) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);
export const HistoryIcon = () => I(<><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></>);
export const RestoreIcon = () => I(<><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></>);
export const CompareIcon = () => I(<><path d="M8 3 4 7l4 4" /><path d="M4 7h16" /><path d="m16 21 4-4-4-4" /><path d="M20 17H4" /></>);
export const CopyIcon = () => I(<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>);
export const CheckIcon = () => I(<path d="M20 6 9 17l-5-5" />);
export const CloseIcon = () => I(<path d="M18 6 6 18M6 6l12 12" />, 16);
