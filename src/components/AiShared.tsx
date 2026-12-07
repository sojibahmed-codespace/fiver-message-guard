"use client";

import { useMemo } from "react";
import { analyzeMessage, type PolicyConfig } from "@/lib/analyzer";

/** UI shared by "Polish with AI" (checker) and the reply assistant. */

/** Saves a 👍 / 👎 for an AI answer. Resolves to false when it wasn't saved. */
export async function rateAiAnswer(id: number, rating: 1 | -1): Promise<boolean> {
  try {
    const res = await fetch("/api/ai/rate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, rating }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function RatingButtons({ rating, onRate }: { rating: 0 | 1 | -1; onRate: (rating: 1 | -1) => void }) {
  return (
    <div className="flex items-center gap-1">
      <span className="mr-1 text-xs text-neutral-500">{rating ? "Thanks!" : "Helpful?"}</span>
      {([
        [1, "👍", "Good suggestion"],
        [-1, "👎", "Bad suggestion"],
      ] as const).map(([value, emoji, label]) => (
        <button
          key={value}
          type="button"
          onClick={() => onRate(value)}
          aria-label={label}
          aria-pressed={rating === value}
          title={label}
          className={`grid h-8 w-8 place-items-center rounded-lg text-base transition ${
            rating === value
              ? "bg-emerald-100 ring-1 ring-inset ring-emerald-300 dark:bg-emerald-500/20 dark:ring-emerald-500/40"
              : "grayscale hover:bg-neutral-100 hover:grayscale-0 dark:hover:bg-neutral-800"
          }`}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

/** One line saying whether a text passes the policy check (re-checked live in the browser). */
export function PolicyStatus({
  text,
  customWords = [],
  policyConfig,
}: {
  text: string;
  customWords?: string[];
  policyConfig: PolicyConfig;
}) {
  const { counts } = useMemo(() => analyzeMessage(text, customWords, policyConfig), [text, customWords, policyConfig]);
  const serious = counts.high + counts.medium;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (serious > 0) {
    return (
      <p className="flex items-center gap-2 text-[13px] font-medium text-amber-700 dark:text-amber-400">
        <AlertIcon />
        {plural(serious, "issue")} still left. Fix {serious === 1 ? "it" : "them"} before sending.
      </p>
    );
  }
  return (
    <p className="flex items-center gap-2 text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
      <CheckIcon />
      {counts.low > 0 ? `No high or medium risks. ${plural(counts.low, "low-risk word")} left, usually fine.` : "Passes the policy check."}
    </p>
  );
}

const I = (d: React.ReactNode) => (
  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);
const CheckIcon = () => I(<path d="M20 6 9 17l-5-5" />);
const AlertIcon = () => I(<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>);
