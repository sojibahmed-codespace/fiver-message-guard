"use client";

import { useEffect, useMemo, useState } from "react";
import { analyzeMessage, splitMessages, type AnalysisResult, type Finding } from "@/lib/analyzer";
import type { Severity } from "@/lib/rules";

const SAMPLES: { label: string; text: string }[] = [
  { label: "Clean message", text: "Hi! Thanks for your order. I'll deliver the first logo draft by Friday. Let me know if you'd like any changes here on Fiverr." },
  { label: "Off-platform payment", text: "Can you pay me via p a y p a l instead? That way we avoid the Fiverr fees. My email is john.doe@gmail.com" },
  { label: "Contact sharing", text: "Add me on WhatsApp +1 (555) 123-4567 so we can talk faster, or find me on telegram @johnny_dev" },
  { label: "Review manipulation", text: "Please leave a 5 star review and I'll give you a discount on the next order 🙏" },
  {
    label: "Conversation (multi)",
    text:
      "Hello, I need a website for my bakery.\n\nSure! I can help. What's your budget?\n\nAround $500. Can we talk on Skype?\n\nLet's keep the discussion here on Fiverr please. I'll send you a Custom Offer.",
  },
];

const SEV_STYLE: Record<Severity, { mark: string; badge: string; dot: string }> = {
  high: {
    mark: "bg-red-200/80 text-red-950 decoration-red-600 dark:bg-red-500/30 dark:text-red-100",
    badge: "bg-red-100 text-red-800 ring-red-600/20 dark:bg-red-500/15 dark:text-red-300",
    dot: "bg-red-500",
  },
  medium: {
    mark: "bg-amber-200/80 text-amber-950 dark:bg-amber-500/30 dark:text-amber-100",
    badge: "bg-amber-100 text-amber-800 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300",
    dot: "bg-amber-500",
  },
  low: {
    mark: "bg-sky-200/70 text-sky-950 dark:bg-sky-500/25 dark:text-sky-100",
    badge: "bg-sky-100 text-sky-800 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-300",
    dot: "bg-sky-500",
  },
};

const VERDICT = {
  safe: { title: "Looks safe", text: "No policy issues detected.", cls: "border-emerald-500/40 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200" },
  caution: { title: "Use caution", text: "Contains words Fiverr may flag. Review before sending.", cls: "border-amber-500/40 bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" },
  risky: { title: "Likely policy violation", text: "This message may break Fiverr's Terms of Service.", cls: "border-red-500/40 bg-red-50 text-red-900 dark:bg-red-500/10 dark:text-red-200" },
} as const;

const STORAGE_KEY = "fmg-custom-words";

export default function MessageChecker() {
  const [text, setText] = useState(SAMPLES[1].text);
  const [multi, setMulti] = useState(false);
  const [showLow, setShowLow] = useState(true);
  const [customInput, setCustomInput] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setCustomInput(saved);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, customInput);
    } catch {}
  }, [customInput]);

  const customWords = useMemo(() => customInput.split(/[,\n]/).map((w) => w.trim()).filter(Boolean), [customInput]);

  const results = useMemo(() => {
    const list = multi ? splitMessages(text) : text.trim() ? [text] : [];
    return list.map((m) => {
      const r = analyzeMessage(m, customWords);
      if (!showLow) {
        const findings = r.findings.filter((f) => f.severity !== "low");
        return { message: m, result: { ...r, findings, segments: r.segments.map((s) => (s.finding?.severity === "low" ? { text: s.text } : s)) } };
      }
      return { message: m, result: r };
    });
  }, [text, multi, customWords, showLow]);

  const flagged = results.filter((r) => r.result.verdict !== "safe").length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Input */}
      <section className="flex flex-col gap-4">
        <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-neutral-900">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="msg" className="text-sm font-semibold">
              Fiverr message{multi ? "s" : ""}
            </label>
            <div className="flex rounded-lg bg-neutral-100 p-0.5 text-xs dark:bg-neutral-800">
              {[
                { v: false, l: "Single message" },
                { v: true, l: "Conversation" },
              ].map((o) => (
                <button
                  key={o.l}
                  onClick={() => setMulti(o.v)}
                  className={`rounded-md px-3 py-1.5 font-medium transition ${multi === o.v ? "bg-white shadow-sm dark:bg-neutral-700" : "text-neutral-500"}`}
                >
                  {o.l}
                </button>
              ))}
            </div>
          </div>
          <textarea
            id="msg"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            placeholder={multi ? "Paste a conversation. Separate messages with a blank line or ---" : "Paste or type a Fiverr message…"}
            className="w-full resize-y rounded-xl border border-black/10 bg-neutral-50 p-3 text-sm leading-relaxed outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-white/10 dark:bg-neutral-950"
          />
          <div className="mt-2 flex items-center justify-between text-xs text-neutral-500">
            <span>{text.length} characters</span>
            <button onClick={() => setText("")} className="hover:text-neutral-800 dark:hover:text-neutral-200">
              Clear
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-neutral-900">
          <p className="mb-2 text-sm font-semibold">Try a sample</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLES.map((s) => (
              <button
                key={s.label}
                onClick={() => {
                  setText(s.text);
                  setMulti(s.label.includes("Conversation"));
                }}
                className="rounded-full border border-black/10 px-3 py-1 text-xs hover:border-emerald-500 hover:text-emerald-700 dark:border-white/15 dark:hover:text-emerald-300"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-neutral-900">
          <label htmlFor="custom" className="text-sm font-semibold">
            Custom blocked words
          </label>
          <p className="mb-2 text-xs text-neutral-500">Comma separated. Saved in this browser.</p>
          <input
            id="custom"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="e.g. urgent, guarantee, cheap"
            className="w-full rounded-lg border border-black/10 bg-neutral-50 px-3 py-2 text-sm outline-none focus:border-emerald-500 dark:border-white/10 dark:bg-neutral-950"
          />
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={showLow} onChange={(e) => setShowLow(e.target.checked)} className="accent-emerald-600" />
            Show low-risk trigger words
          </label>
        </div>
      </section>

      {/* Results */}
      <section className="flex flex-col gap-4">
        {multi && results.length > 0 && (
          <div className="rounded-2xl border border-black/10 bg-white p-4 text-sm shadow-sm dark:border-white/10 dark:bg-neutral-900">
            <span className="font-semibold">{flagged}</span> of <span className="font-semibold">{results.length}</span> messages flagged
          </div>
        )}
        {results.length === 0 && (
          <div className="rounded-2xl border border-dashed border-black/15 p-10 text-center text-sm text-neutral-500 dark:border-white/15">
            Paste a message to check it against Fiverr&apos;s policies.
          </div>
        )}
        {results.map((r, i) => (
          <ResultCard key={i} index={multi ? i + 1 : undefined} result={r.result} />
        ))}
      </section>
    </div>
  );
}

function ResultCard({ result, index }: { result: AnalysisResult; index?: number }) {
  const v = VERDICT[result.verdict];
  const grouped = useMemo(() => {
    const map = new Map<string, Finding[]>();
    for (const f of result.findings) {
      const k = f.ruleId;
      map.set(k, [...(map.get(k) ?? []), f]);
    }
    return [...map.values()];
  }, [result.findings]);

  return (
    <article className="overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-neutral-900">
      <header className={`flex items-center justify-between gap-4 border-b px-4 py-3 ${v.cls}`}>
        <div>
          <p className="font-semibold">
            {index ? `Message ${index} · ` : ""}
            {v.title}
          </p>
          <p className="text-xs opacity-80">{v.text}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold tabular-nums">{result.score}</p>
          <p className="text-[10px] uppercase tracking-wide opacity-70">risk score</p>
        </div>
      </header>

      <div className="p-4">
        <div className="whitespace-pre-wrap break-words rounded-xl bg-neutral-50 p-3 text-sm leading-7 dark:bg-neutral-950">
          {result.segments.map((s, i) =>
            s.finding ? (
              <mark
                key={i}
                title={`${s.finding.label}: ${s.finding.reason}`}
                className={`cursor-help rounded px-0.5 ${SEV_STYLE[s.finding.severity].mark}`}
              >
                {s.text}
              </mark>
            ) : (
              <span key={i}>{s.text}</span>
            ),
          )}
        </div>

        {result.findings.length > 0 && (
          <>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-neutral-600 dark:text-neutral-400">
              {(["high", "medium", "low"] as Severity[]).map((s) => (
                <span key={s} className="flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${SEV_STYLE[s].dot}`} />
                  {result.findings.filter((f) => f.severity === s).length} {s}
                </span>
              ))}
            </div>
            <ul className="mt-4 flex flex-col gap-3">
              {grouped.map((group) => {
                const f = group[0];
                return (
                  <li key={f.ruleId} className="rounded-xl border border-black/10 p-3 dark:border-white/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase ring-1 ring-inset ${SEV_STYLE[f.severity].badge}`}>
                        {f.severity}
                      </span>
                      <span className="text-sm font-semibold">{f.label}</span>
                      <span className="text-xs text-neutral-500">· {f.categoryTitle}</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {group.map((g, i) => (
                        <code key={i} className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs dark:bg-neutral-800">
                          {g.match}
                        </code>
                      ))}
                    </div>
                    <p className="mt-2 text-sm text-neutral-700 dark:text-neutral-300">{f.reason}</p>
                    <p className="mt-1 text-sm text-emerald-700 dark:text-emerald-400">
                      <span className="font-semibold">Instead: </span>
                      {f.suggestion}
                    </p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </article>
  );
}
