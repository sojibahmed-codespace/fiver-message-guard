"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PolicyConfig } from "@/lib/analyzer";
import {
  AI_KEY_ANCHOR,
  AI_MAX_DETAILS,
  AI_MAX_MESSAGE,
  REPLY_INTENTS,
  REPLY_LENGTHS,
  REPLY_TONES,
  type AiUserStatus,
  type ReplyIntent,
  type ReplyLength,
  type ReplyTone,
} from "@/lib/ai/constants";
import { handOff } from "@/lib/handoff";
import { AddKeyLink, AiKeyBadge, PolicyStatus, RatingButtons, rateAiAnswer, statusAfterAnswer } from "@/components/AiShared";
import { replaceTextareaValue, useVersionHistory, type Version } from "@/hooks/useVersionHistory";
import { UndoToast, VersionsButton, useUndoShortcut } from "@/components/VersionHistory";

/* Loaded only when opened. */
const VersionsPanel = dynamic(() => import("@/components/VersionsPanel").then((m) => m.VersionsPanel), { ssr: false });

/** Tone and length, remembered in this browser. */
const PREFS_KEY = "fmg-reply-prefs";
/** The form, kept for a moment while the user signs in. */
const DRAFT_KEY = "fmg-reply-draft";
/** Earlier replies for the current buyer message, and the reply as last edited (this browser only). */
const VERSIONS_KEY = "fmg-reply-versions";
const REPLY_TEXT_KEY = "fmg-reply-text";

interface Props {
  /** AI is turned on, and the site key is configured or users can add their own. */
  aiAvailable: boolean;
  signedIn: boolean;
  /** Which key AI uses for this user and the uses left; null when signed out. */
  initialStatus: AiUserStatus | null;
  policyConfig: PolicyConfig;
}

/** A reply from /api/ai/reply. */
type Reply = {
  /** null = brought back from this browser's history after a refresh (can't be rated). */
  id: number | null;
  text: string;
  notes: string;
  buyerWarning: string[] | null;
  rating: 0 | 1 | -1;
};

const FIELD =
  "w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-3 text-[15px] leading-6 outline-none transition placeholder:text-neutral-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-950 dark:focus:bg-neutral-950";
const LABEL = "mb-2 block text-sm font-medium";

export default function ReplyAssistant({ aiAvailable, signedIn, initialStatus, policyConfig }: Props) {
  const router = useRouter();
  const [buyerMessage, setBuyerMessage] = useState("");
  const [intent, setIntent] = useState<ReplyIntent>("answer");
  const [tone, setTone] = useState<ReplyTone>("friendly");
  const [length, setLength] = useState<ReplyLength>("short");
  const [details, setDetails] = useState("");
  const [loading, setLoading] = useState(false);
  /** link: the error links to the account page ("add" your own key, or "check" it). */
  const [error, setError] = useState<{ text: string; at: "form" | "reply"; link?: "add" | "check" | null } | null>(null);
  const [reply, setReply] = useState<Reply | null>(null);
  const [status, setStatus] = useState<AiUserStatus | null>(initialStatus);
  /** The last reply was written by the site AI because the user's own key failed. */
  const [fellBack, setFellBack] = useState(false);
  const [copied, setCopied] = useState(false);
  const prefsLoaded = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const [showVersions, setShowVersions] = useState(false);
  const [undo, setUndo] = useState<{ id: number; message: string; previous: string; applied: string } | null>(null);
  const history = useVersionHistory(VERSIONS_KEY);
  const { versions, tag: historyFor, hydrated: historyReady, save: saveVersion, reset: resetVersions } = history;
  const restored = useRef(false);

  /* ---------- remembered settings and the draft from before sign-in ---------- */
  useEffect(() => {
    try {
      const prefs = JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}") as { tone?: unknown; length?: unknown };
      if (REPLY_TONES.some((t) => t.id === prefs.tone)) setTone(prefs.tone as ReplyTone);
      if (REPLY_LENGTHS.some((l) => l.id === prefs.length)) setLength(prefs.length as ReplyLength);
    } catch {}
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as {
        buyerMessage?: unknown;
        intent?: unknown;
        details?: unknown;
      } | null;
      if (draft) {
        sessionStorage.removeItem(DRAFT_KEY);
        if (typeof draft.buyerMessage === "string") setBuyerMessage(draft.buyerMessage);
        if (REPLY_INTENTS.some((i) => i.id === draft.intent)) setIntent(draft.intent as ReplyIntent);
        if (typeof draft.details === "string") setDetails(draft.details);
      }
    } catch {}
    prefsLoaded.current = true;
  }, []);
  useEffect(() => {
    if (!prefsLoaded.current) return;
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ tone, length }));
    } catch {}
  }, [tone, length]);

  // After a refresh, bring back the last reply and its buyer message from this browser's history.
  useEffect(() => {
    if (!historyReady || restored.current) return;
    restored.current = true;
    if (!versions.length) return;
    let text = versions[versions.length - 1].text;
    try {
      text = localStorage.getItem(REPLY_TEXT_KEY) || text;
    } catch {}
    setReply((r) => r ?? { id: null, text, notes: "", buyerWarning: null, rating: 0 });
    setBuyerMessage((b) => b || historyFor);
  }, [historyReady, versions, historyFor]);

  const replyText = reply?.text ?? null;
  useEffect(() => {
    if (!historyReady || replyText === null) return;
    try {
      localStorage.setItem(REPLY_TEXT_KEY, replyText);
    } catch {}
  }, [historyReady, replyText]);

  const closeUndo = useCallback(() => setUndo(null), []);
  const closeVersions = useCallback(() => setShowVersions(false), []);
  useEffect(() => {
    if (undo && replyText !== undo.applied) setUndo(null);
  }, [replyText, undo]);

  /** Puts `next` in the reply box (typed, so Ctrl/Cmd+Z works); the current text is kept as a version first. */
  function replaceReply(next: string, undoMessage?: string) {
    if (!reply || next === reply.text) return;
    const previous = reply.text;
    saveVersion(previous);
    if (!replaceTextareaValue(replyRef.current, next)) setReply((r) => (r ? { ...r, text: next } : r));
    setUndo(undoMessage ? { id: Date.now(), message: undoMessage, previous, applied: next } : null);
  }
  const undoReplace = undo
    ? () => {
        replaceReply(undo.previous);
        setUndo(null);
      }
    : null;
  useUndoShortcut(undoReplace);

  function restoreVersion(v: Version, label: string) {
    setShowVersions(false);
    replaceReply(v.text, `${label} restored`);
  }

  // Bring a new reply into view (on phones it is below the form).
  const replyId = reply?.id ?? null;
  useEffect(() => {
    if (replyId !== null) resultRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [replyId]);

  if (!aiAvailable) return <NotAvailable />;

  async function writeReply(at: "form" | "reply") {
    if (loading) return;
    const message = buyerMessage.trim();
    if (!message) return setError({ text: "Paste the buyer's message first.", at });
    if (message.length > AI_MAX_MESSAGE)
      return setError({ text: `The buyer's message is too long. The limit is ${AI_MAX_MESSAGE.toLocaleString("en-US")} characters.`, at });

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/reply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ buyerMessage: message, intent, tone, length, details: details.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.text !== "string") {
        if (data?.code === "limit") setStatus((s) => (s && s.source === "site" ? { ...s, remaining: 0 } : s));
        setError({
          at,
          link: data?.addKey ? "add" : data?.code === "invalid_key" || data?.code === "quota" ? "check" : null,
          text:
            res.status === 401
              ? "You're signed out. Sign in again to use AI."
              : typeof data?.error === "string"
                ? data.error
                : "AI is busy right now. Please try again later.",
        });
        return;
      }
      // Earlier replies to the same buyer message (and your edits) stay in Versions;
      // a new buyer message starts a new history.
      if (historyFor !== message) resetVersions(message);
      else if (reply) saveVersion(reply.text);
      saveVersion(data.text, "reply");
      setUndo(null);
      setReply({
        id: data.id,
        text: data.text,
        notes: typeof data.notes === "string" ? data.notes : "",
        buyerWarning: Array.isArray(data.buyerWarning) && data.buyerWarning.length ? data.buyerWarning : null,
        rating: 0,
      });
      setStatus((s) => statusAfterAnswer(s, data) ?? s);
      setFellBack(data.fellBack === true);
      setCopied(false);
    } catch {
      setError({ at, text: "Couldn't reach the server. Check your connection and try again." });
    } finally {
      setLoading(false);
    }
  }

  async function copy() {
    if (!reply) return;
    try {
      await navigator.clipboard.writeText(reply.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError({ at: "reply", text: "Couldn't copy. Select the text and copy it yourself." });
    }
  }

  function openInChecker() {
    if (!reply) return;
    handOff(reply.text, "reply");
    router.push("/");
  }

  async function rate(rating: 1 | -1) {
    if (!reply || reply.id === null) return;
    const { id, rating: before } = reply;
    const set = (r: Reply["rating"]) => setReply((x) => (x && x.id === id ? { ...x, rating: r } : x));
    set(rating);
    if (!(await rateAiAnswer(id, rating))) set(before);
  }

  function saveDraft() {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ buyerMessage, intent, details }));
    } catch {}
  }

  const errorText = (e: NonNullable<typeof error>) => (
    <>
      {e.text}
      {e.link && (
        <>
          {" "}
          <AddKeyLink>{e.link === "add" ? "Add your key" : "Open your account"}</AddKeyLink>
        </>
      )}
    </>
  );
  // Signed in, but the site AI isn't for this user and they have no working key of their own.
  const needsKey = signedIn && status !== null && !status.available;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
      {/* ------------------------------ Form ------------------------------ */}
      <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
        <form
          className="flex flex-col gap-5 p-4 sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void writeReply("form");
          }}
        >
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="buyer-message" className={LABEL}>
                Buyer&apos;s message
              </label>
              <span className={`text-xs tabular-nums ${buyerMessage.length > AI_MAX_MESSAGE ? "text-red-600" : "text-neutral-400"}`}>
                {buyerMessage.length.toLocaleString("en-US")} / {AI_MAX_MESSAGE.toLocaleString("en-US")}
              </span>
            </div>
            <textarea
              id="buyer-message"
              value={buyerMessage}
              onChange={(e) => setBuyerMessage(e.target.value)}
              rows={8}
              placeholder="Paste the message you got from the buyer…"
              className={`${FIELD} min-h-40 resize-y`}
            />
          </div>

          <fieldset>
            <legend className={LABEL}>What do you want to say?</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="What do you want to say?">
              {REPLY_INTENTS.map((i) => (
                <button
                  key={i.id}
                  type="button"
                  role="radio"
                  aria-checked={intent === i.id}
                  onClick={() => setIntent(i.id)}
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition ${
                    intent === i.id
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700"
                  }`}
                >
                  {i.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <Toggle label="Tone" options={REPLY_TONES} value={tone} onChange={setTone} />
            <Toggle label="Length" options={REPLY_LENGTHS} value={length} onChange={setLength} />
          </div>

          <div>
            <label htmlFor="details" className={LABEL}>
              Anything to include? <span className="font-normal text-neutral-400">(optional)</span>
            </label>
            <textarea
              id="details"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={AI_MAX_DETAILS}
              rows={2}
              placeholder="e.g. price $50, 3 days, 2 revisions"
              className={`${FIELD} resize-y py-2.5 text-sm`}
            />
          </div>

          <div className="flex flex-col gap-2 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {needsKey ? (
                status.canAddKey ? (
                  <Link
                    href={AI_KEY_ANCHOR}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    <span aria-hidden>✨</span>
                    Add your own key to use AI
                  </Link>
                ) : (
                  <span className="text-sm text-neutral-500">AI is not available right now.</span>
                )
              ) : signedIn ? (
                <button
                  type="submit"
                  disabled={loading}
                  aria-busy={loading}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-70"
                >
                  {loading ? <SpinnerIcon /> : <span aria-hidden>✨</span>}
                  {loading ? "Writing…" : "Write reply"}
                </button>
              ) : (
                <Link
                  href="/login?next=/reply"
                  onClick={saveDraft}
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <span aria-hidden>✨</span>
                  Sign in to use AI
                </Link>
              )}
              {signedIn && <AiKeyBadge status={status} />}
            </div>
            {error?.at === "form" ? (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[13px] leading-5 text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {errorText(error)}
              </p>
            ) : (
              <p className="text-[11px] leading-4 text-neutral-500">
                {signedIn
                  ? "Write reply sends the buyer's message to an AI service."
                  : "AI replies are free with an account. Your message stays here while you sign in."}
              </p>
            )}
          </div>
        </form>
      </section>

      {/* ------------------------------ Result ------------------------------ */}
      <section ref={resultRef} className="flex scroll-mt-4 flex-col gap-4" aria-live="polite">
        {reply?.buyerWarning && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3.5 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              <AlertIcon />
              Careful: this buyer&apos;s message breaks Fiverr&apos;s rules
            </p>
            <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-9 text-[13px] leading-5">
              {reply.buyerWarning.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {reply ? (
          <div
            aria-label="AI reply"
            role="region"
            className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm dark:border-emerald-500/30 dark:bg-neutral-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-neutral-200 px-4 py-2.5 dark:border-neutral-800">
              <label htmlFor="reply-text" className="flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden>✨</span>
                Your reply
              </label>
              <span className="flex items-center gap-2">
                <AiKeyBadge status={status} />
                {versions.length > 1 && <VersionsButton count={versions.length} onClick={() => setShowVersions(true)} className="-mr-1.5" />}
              </span>
            </div>
            <div className="flex flex-col gap-2 p-4">
              <textarea
                ref={replyRef}
                id="reply-text"
                value={reply.text}
                onChange={(e) => {
                  const text = e.target.value;
                  setReply((r) => (r ? { ...r, text } : r));
                }}
                rows={Math.min(18, Math.max(8, reply.text.split("\n").length + 2))}
                className={`${FIELD} max-h-[36rem] min-h-48 resize-y bg-emerald-50/40 field-sizing-content dark:bg-emerald-500/5`}
              />
              <PolicyStatus text={reply.text} policyConfig={policyConfig} />
              {reply.notes && (
                <div className="flex gap-2 rounded-lg bg-neutral-50 px-3 py-2 text-[13px] leading-5 text-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300">
                  <span className="mt-0.5 shrink-0 text-neutral-400">
                    <BulbIcon />
                  </span>
                  <span>{reply.notes}</span>
                </div>
              )}
              {fellBack && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] leading-5 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                  Your own key didn&apos;t work, so the site AI wrote this. <AddKeyLink>Check your key</AddKeyLink>
                </p>
              )}
              {error?.at === "reply" && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[13px] leading-5 text-red-700 dark:bg-red-500/10 dark:text-red-300">
                  {errorText(error)}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 px-4 py-3 dark:border-neutral-800">
              <button
                type="button"
                onClick={copy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700"
              >
                {copied ? <CheckIcon /> : <CopyIcon />}
                {copied ? "Copied!" : "Copy"}
              </button>
              <button type="button" onClick={openInChecker} className={SECONDARY}>
                <ShieldIcon />
                Open in checker
              </button>
              <button type="button" onClick={() => writeReply("reply")} disabled={loading} aria-busy={loading} className={SECONDARY}>
                {loading ? <SpinnerIcon /> : <RetryIcon />}
                {loading ? "Writing…" : "Try again"}
              </button>
              {reply.id !== null && (
                <div className="ml-auto">
                  <RatingButtons rating={reply.rating} onRate={rate} />
                </div>
              )}
            </div>
            <p className="border-t border-neutral-200 bg-neutral-50/60 px-4 py-2 text-[11px] leading-4 text-neutral-500 dark:border-neutral-800 dark:bg-neutral-950/30">
              The buyer&apos;s message is sent to an AI service to write this reply.
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-neutral-300 bg-white/60 px-6 py-12 text-center dark:border-neutral-700 dark:bg-neutral-900/40">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-emerald-50 text-xl dark:bg-emerald-500/10" aria-hidden>
              {loading ? <SpinnerIcon /> : "✨"}
            </span>
            <p className="text-sm font-medium">{loading ? "Writing your reply…" : "Your reply will appear here"}</p>
            <p className="max-w-sm text-[13px] leading-5 text-neutral-500">
              {loading
                ? "This usually takes a few seconds."
                : "Paste the buyer's message, choose what you want to say, and add any details like price or delivery time. You can edit the reply before you copy it."}
            </p>
          </div>
        )}
      </section>

      {showVersions && reply && (
        <VersionsPanel versions={versions} current={reply.text} onRestore={restoreVersion} onClose={closeVersions} />
      )}
      {undo && undoReplace && <UndoToast key={undo.id} message={undo.message} onUndo={undoReplace} onClose={closeUndo} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */

const SECONDARY =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 ring-1 ring-inset ring-neutral-200 hover:bg-neutral-50 disabled:cursor-wait disabled:opacity-60 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800";

function Toggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div>
      <p className={LABEL} id={`toggle-${label}`}>
        {label}
      </p>
      <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 text-[13px] dark:bg-neutral-800" role="radiogroup" aria-labelledby={`toggle-${label}`}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            className={`rounded-md px-3.5 py-1 font-medium transition ${
              value === o.id
                ? "bg-white text-neutral-900 shadow-sm dark:bg-neutral-700 dark:text-white"
                : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function NotAvailable() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-2xl border border-neutral-200 bg-white px-6 py-12 text-center shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
      <span className="grid h-11 w-11 place-items-center rounded-full bg-neutral-100 text-xl dark:bg-neutral-800" aria-hidden>
        ✨
      </span>
      <h2 className="text-base font-semibold">AI replies are not available right now</h2>
      <p className="max-w-sm text-sm leading-6 text-neutral-500">
        You can still write a great reply yourself: start from one of our templates, then check it before you send it.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link href="/templates" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700">
          Browse templates
        </Link>
        <Link href="/" className={SECONDARY}>
          Open the checker
        </Link>
      </div>
    </div>
  );
}

/* ------------------------------ Icons ------------------------------ */

const I = (d: React.ReactNode, size = 14) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);
const CopyIcon = () => I(<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>);
const CheckIcon = () => I(<path d="M20 6 9 17l-5-5" />);
const BulbIcon = () => I(<><path d="M9 18h6M10 22h4" /><path d="M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z" /></>);
const ShieldIcon = () => I(<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />);
const AlertIcon = () => I(<><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>, 16);
const RetryIcon = () => I(<><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /></>);
const SpinnerIcon = () => (
  <svg width={14} height={14} viewBox="0 0 24 24" fill="none" className="animate-spin" aria-hidden>
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
