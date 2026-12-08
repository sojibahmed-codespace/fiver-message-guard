"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { AiStatusResponse } from "@/app/api/ai/status/route";
import { AI_KEY_ANCHOR, type AiUserStatus } from "@/lib/ai/constants";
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

/* ------------------------------------------------------------------ */
/* Own key: badge, "add your key" link, status hook                    */
/* ------------------------------------------------------------------ */

/** Which key the next AI request uses: "Your key" (emerald) or "Site AI · N left". */
export function AiKeyBadge({ status }: { status: AiUserStatus | null | undefined }) {
  if (!status?.available || !status.source) return null;
  if (status.source === "user") {
    return (
      <span
        title="AI requests use your own API key"
        className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
      >
        Your key
      </span>
    );
  }
  return (
    <span
      title="AI requests use the site's AI, with a daily limit"
      className="inline-flex items-center rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300"
    >
      Site AI{status.remaining !== null && <> · {status.remaining} left</>}
    </span>
  );
}

/** A link to the "Your AI key" card on the account page. */
export function AddKeyLink({ children = "Add your own key" }: { children?: React.ReactNode }) {
  return (
    <Link href={AI_KEY_ANCHOR} className="font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-800 dark:text-emerald-400">
      {children}
    </Link>
  );
}

/**
 * The signed-in user's AI status (GET /api/ai/status), for pages that can't read it on the
 * server (the static checker). `undefined` while loading. Update it after each AI answer.
 */
export function useAiStatus(active: boolean, initial?: AiUserStatus | null) {
  const [status, setStatus] = useState<AiUserStatus | null | undefined>(initial);
  useEffect(() => {
    if (!active || initial !== undefined) return;
    let live = true;
    fetch("/api/ai/status", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? (r.json() as Promise<AiStatusResponse>) : null))
      .catch(() => null)
      .then((s) => live && setStatus(s));
    return () => {
      live = false;
    };
  }, [active, initial]);
  return [status, setStatus] as const;
}

/** The status after an AI answer: which key answered and the uses left. */
export function statusAfterAnswer(prev: AiUserStatus | null | undefined, data: { keySource?: unknown; remaining?: unknown }): AiUserStatus | null | undefined {
  if (!prev) return prev;
  const remaining = typeof data.remaining === "number" ? data.remaining : null;
  // After a fallback the site answered, but the next request still tries the user's key first.
  if (prev.source === "user") return prev;
  return { ...prev, source: data.keySource === "user" ? "user" : "site", remaining };
}
