"use client";

import { useState, useTransition } from "react";
import { buttonCls, inputCls } from "@/components/admin/styles";
import { AiKeyBadge, statusAfterAnswer, useAiStatus } from "@/components/AiShared";
import { draftTemplate } from "../../ai-actions";

export type Draft = { title: string; description: string; body: string; notes: string; issuesLeft: number };

/** "✨ Draft with AI": a short description in, a template draft out. Saves nothing. */
export default function AiDraftBox({
  categories,
  categoryId,
  onCategoryChange,
  onDraft,
  onClose,
}: {
  categories: { id: string; title: string }[];
  categoryId: string;
  onCategoryChange: (id: string) => void;
  /** Return false to keep the box open (e.g. the admin didn't want to replace their text). */
  onDraft: (draft: Draft) => boolean;
  onClose: () => void;
}) {
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  // "Your key" / "Site AI": an admin's own key is used for drafts too.
  const [status, setStatus] = useAiStatus(true);

  function write() {
    setError("");
    start(async () => {
      try {
        const r = await draftTemplate({ description, categoryId });
        if (!r.ok) return setError(r.error);
        setStatus((st) => statusAfterAnswer(st, { keySource: r.keySource, remaining: null }));
        if (r.fellBack) setError("Your own key didn't work, so the site AI wrote this draft. Check your key on your account page.");
        if (onDraft(r)) setDescription("");
      } catch {
        setError("Something went wrong. Please try again.");
      }
    });
  }

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">✨ Draft with AI</p>
          <p className="text-xs text-neutral-500">Describe the message. AI writes a draft with blanks; nothing is saved until you click Save.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-md px-1.5 text-lg leading-none text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
          ×
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className="block">
          <span className="sr-only">What should the template say?</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !pending) write();
            }}
            rows={2}
            maxLength={500}
            placeholder="e.g. Tell the buyer the order is delayed one day because of revisions"
            className={`${inputCls} resize-y`}
          />
        </label>
        <label className="block">
          <span className="sr-only">Category</span>
          <select value={categoryId} onChange={(e) => onCategoryChange(e.target.value)} className={inputCls}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={write} disabled={pending || description.trim().length < 8} className={buttonCls("primary")}>
          {pending ? "Writing…" : "✨ Write draft"}
        </button>
        <AiKeyBadge status={status} />
        <span className="text-xs text-neutral-500">Your description is sent to an AI service.</span>
      </div>
    </div>
  );
}
