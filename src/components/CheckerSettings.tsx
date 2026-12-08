"use client";

import { useEffect, useRef, useState } from "react";
import { CloseIcon, LockIcon, SlidersIcon } from "@/components/checker-icons";

/** Quick picks for the blocked words list (only the ones not added yet are shown). */
const SUGGESTED_WORDS = ["urgent", "guarantee", "cheap", "discount", "100%", "asap"];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  checkWriting: boolean;
  onCheckWriting: (on: boolean) => void;
  words: string[];
  onWords: (words: string[]) => void;
  /** Blocked words (lower case) found in the message right now. */
  found: Set<string>;
  dictionary: string[];
  onDictionary: (words: string[]) => void;
};

/** The "Checks" line under the editor and its settings panel. */
export function CheckerSettings(p: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const foundCount = p.words.filter((w) => p.found.has(w.toLowerCase())).length;

  const { open, onOpenChange } = p;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpenChange(false);
    window.addEventListener("keydown", onKey);
    panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  return (
    <div className="text-[13px]">
      {/* Summary line */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 pt-0.5">
          <span className="mr-0.5 font-medium text-neutral-900 dark:text-white">Checks</span>
          <CheckChip on>Policy</CheckChip>
          <CheckChip on>Contact info</CheckChip>
          <CheckChip on={p.checkWriting} onClick={() => p.onOpenChange(true)}>
            Spelling
          </CheckChip>
          {p.words.length > 0 && (
            <button
              type="button"
              onClick={() => p.onOpenChange(true)}
              className={`rounded-full px-2.5 py-0.5 ring-1 transition ${
                foundCount
                  ? "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30"
                  : "bg-white text-neutral-600 ring-neutral-200 hover:ring-neutral-300 dark:bg-neutral-900 dark:text-neutral-300 dark:ring-neutral-700"
              }`}
            >
              {p.words.length} blocked {p.words.length === 1 ? "word" : "words"}
              {foundCount > 0 && ` · ${foundCount} found`}
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => p.onOpenChange(!p.open)}
          aria-expanded={p.open}
          aria-controls="checker-settings"
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 font-medium transition ${
            p.open
              ? "bg-emerald-600 text-white hover:bg-emerald-700"
              : "text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10"
          }`}
        >
          <SlidersIcon />
          {p.open ? "Done" : "Settings"}
        </button>
      </div>

      {p.open && (
        <div
          ref={panelRef}
          id="checker-settings"
          className="mt-3 animate-fade-up scroll-mt-6 overflow-hidden rounded-[20px] bg-white shadow-[0_10px_40px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.04] dark:bg-neutral-900 dark:ring-white/10"
        >
          <div className="flex items-start justify-between gap-3 border-b border-neutral-100 px-5 py-4 dark:border-neutral-800">
            <div>
              <h2 className="text-[15px] font-semibold text-neutral-900 dark:text-white">Check settings</h2>
              <p className="text-neutral-500">Saved in this browser only. Changes apply as you type.</p>
            </div>
            <button
              type="button"
              onClick={() => p.onOpenChange(false)}
              aria-label="Close settings"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-800 dark:hover:bg-neutral-800 dark:hover:text-white"
            >
              <CloseIcon />
            </button>
          </div>

          <div className="stagger grid divide-y divide-neutral-100 md:grid-cols-3 md:divide-x md:divide-y-0 dark:divide-neutral-800">
            {/* What to check */}
            <section className="p-5" style={{ "--i": 0 } as React.CSSProperties}>
              <SectionTitle>What to check</SectionTitle>
              <ul className="mt-3 space-y-1">
                <CheckRow title="Fiverr policy" hint="Words Fiverr may flag." />
                <CheckRow title="Contact info" hint="Emails, phones, other apps." />
                <li>
                  <label className="-mx-2 flex cursor-pointer items-center justify-between gap-4 rounded-xl px-2 py-2 transition hover:bg-neutral-50 dark:hover:bg-neutral-800/60">
                    <span>
                      <span className="block text-sm font-medium text-neutral-900 dark:text-white">Spelling &amp; grammar</span>
                      <span className="text-neutral-500">Typos and small mistakes.</span>
                    </span>
                    <Switch on={p.checkWriting} onChange={p.onCheckWriting} label="Spelling and grammar" />
                  </label>
                </li>
              </ul>
            </section>

            {/* Blocked words */}
            <section className="p-5" style={{ "--i": 1 } as React.CSSProperties}>
              <div className="flex items-baseline justify-between gap-2">
                <SectionTitle>Your blocked words</SectionTitle>
                {p.words.length > 0 && <ClearAll onClear={() => p.onWords([])} />}
              </div>
              <p className="mt-1 text-neutral-500">Marked in your message like a policy issue.</p>
              <WordInput
                id="blocked-words"
                placeholder={p.words.length ? "Add another…" : "Type a word, press Enter"}
                words={p.words}
                onAdd={(add) => p.onWords(merge(p.words, add))}
                onRemove={(w) => p.onWords(p.words.filter((x) => x !== w))}
                highlight={(w) => p.found.has(w.toLowerCase())}
              />
              {foundCount > 0 && (
                <p className="mt-2 flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  {foundCount} {foundCount === 1 ? "is" : "are"} in your message now
                </p>
              )}
              <Suggestions
                words={SUGGESTED_WORDS.filter((s) => !p.words.some((w) => w.toLowerCase() === s))}
                onPick={(w) => p.onWords(merge(p.words, [w]))}
              />
            </section>

            {/* Dictionary */}
            <section className="p-5" style={{ "--i": 2 } as React.CSSProperties}>
              <div className="flex items-baseline justify-between gap-2">
                <SectionTitle>Your dictionary</SectionTitle>
                {p.dictionary.length > 0 && <ClearAll onClear={() => p.onDictionary([])} />}
              </div>
              <p className="mt-1 text-neutral-500">Never marked as misspelled: names, brands, tech words.</p>
              <WordInput
                id="dictionary-words"
                placeholder={p.dictionary.length ? "Add another…" : "e.g. Figma, WordPress"}
                words={p.dictionary}
                onAdd={(add) => p.onDictionary(merge(p.dictionary, add))}
                onRemove={(w) => p.onDictionary(p.dictionary.filter((x) => x !== w))}
              />
              {!p.dictionary.length && (
                <p className="mt-2 text-neutral-400">
                  Tip: use <span className="font-medium text-neutral-600 dark:text-neutral-300">Add to dictionary</span> on a
                  spelling issue.
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

/** Adds words, skipping ones already there (any case). */
function merge(list: string[], add: string[]) {
  const seen = new Set(list.map((w) => w.toLowerCase()));
  const out = [...list];
  for (const raw of add) {
    const w = raw.trim().slice(0, 60);
    if (w && !seen.has(w.toLowerCase())) {
      seen.add(w.toLowerCase());
      out.push(w);
    }
  }
  return out.slice(0, 100);
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">{children}</h3>;
}

function CheckChip({ on, onClick, children }: { on: boolean; onClick?: () => void; children: React.ReactNode }) {
  const cls = `flex items-center gap-1.5 rounded-full px-2.5 py-0.5 ring-1 ${
    on
      ? "bg-emerald-50 text-emerald-800 ring-emerald-200/70 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30"
      : "bg-neutral-100 text-neutral-400 line-through ring-neutral-200 dark:bg-neutral-800 dark:ring-neutral-700"
  }`;
  const dot = <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-emerald-500" : "bg-neutral-300 dark:bg-neutral-600"}`} />;
  if (!onClick || on)
    return (
      <span className={cls}>
        {dot}
        {children}
      </span>
    );
  return (
    <button type="button" onClick={onClick} title="Turned off. Open settings" className={`${cls} transition hover:ring-neutral-300`}>
      {dot}
      {children}
    </button>
  );
}

function CheckRow({ title, hint }: { title: string; hint: string }) {
  return (
    <li className="flex items-center justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium text-neutral-900 dark:text-white">{title}</span>
        <span className="text-neutral-500">{hint}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500 dark:bg-neutral-800">
        <LockIcon />
        Always on
      </span>
    </li>
  );
}

/** Chips plus a text box: Enter, comma or Tab adds; Backspace in an empty box removes the last chip; pasting a list adds them all. */
function WordInput({
  id,
  words,
  placeholder,
  onAdd,
  onRemove,
  highlight,
}: {
  id: string;
  words: string[];
  placeholder: string;
  onAdd: (words: string[]) => void;
  onRemove: (word: string) => void;
  highlight?: (word: string) => boolean;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const commit = (raw = value) => {
    const parts = raw.split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
    if (parts.length) onAdd(parts);
    setValue("");
  };

  return (
    <div
      onClick={() => inputRef.current?.focus()}
      className="mt-3 flex min-h-11 cursor-text flex-wrap items-center gap-1.5 rounded-xl border border-neutral-200 bg-white p-1.5 transition focus-within:border-emerald-500 focus-within:ring-4 focus-within:ring-emerald-500/10 dark:border-neutral-700 dark:bg-neutral-950"
    >
      {words.map((w) => {
        const hot = highlight?.(w);
        return (
          <span
            key={w}
            className={`flex animate-pop-in items-center gap-1 rounded-lg py-1 pl-2.5 pr-1 text-[13px] ${
              hot
                ? "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200"
                : "bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100"
            }`}
          >
            {w}
            <button
              type="button"
              aria-label={`Remove ${w}`}
              onClick={(e) => {
                e.stopPropagation();
                onRemove(w);
              }}
              className="grid h-5 w-5 place-items-center rounded-md text-neutral-400 transition hover:bg-black/5 hover:text-neutral-800 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <span className="scale-75">
                <CloseIcon />
              </span>
            </button>
          </span>
        );
      })}
      <input
        ref={inputRef}
        id={id}
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          if (/[,\n]/.test(v)) commit(v);
          else setValue(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || (e.key === "Tab" && value.trim())) {
            e.preventDefault();
            commit();
          } else if (e.key === "Backspace" && !value && words.length) {
            onRemove(words[words.length - 1]);
          }
        }}
        onBlur={() => commit()}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={60}
        className="min-w-[8rem] flex-1 bg-transparent px-1.5 py-1 text-sm outline-none placeholder:text-neutral-400"
      />
    </div>
  );
}

function Suggestions({ words, onPick }: { words: string[]; onPick: (w: string) => void }) {
  if (!words.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <span className="text-neutral-400">Quick add:</span>
      {words.map((w) => (
        <button
          key={w}
          type="button"
          onClick={() => onPick(w)}
          className="rounded-full border border-dashed border-neutral-300 px-2 py-0.5 text-neutral-600 transition hover:border-emerald-500 hover:text-emerald-700 dark:border-neutral-700 dark:text-neutral-300 dark:hover:text-emerald-400"
        >
          + {w}
        </button>
      ))}
    </div>
  );
}

/** "Clear all" that asks once before it clears. */
function ClearAll({ onClear }: { onClear: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 3000);
    return () => clearTimeout(t);
  }, [sure]);
  return (
    <button
      type="button"
      onClick={() => (sure ? (onClear(), setSure(false)) : setSure(true))}
      className={`shrink-0 text-xs font-medium transition ${sure ? "text-red-600 dark:text-red-400" : "text-neutral-400 hover:text-neutral-700 dark:hover:text-white"}`}
    >
      {sure ? "Tap again to clear" : "Clear all"}
    </button>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        onChange(!on);
      }}
      className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}
