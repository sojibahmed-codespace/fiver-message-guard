"use client";

import Link from "next/link";
import { useActionState, useMemo, useRef, useState } from "react";
import { saveTemplate } from "../../actions";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { buttonCls, cardCls, inputCls } from "@/components/admin/styles";
import { analyzeMessage, type PolicyConfig } from "@/lib/analyzer";
import { VARIABLES, fillTemplate, variableLabel } from "@/lib/templates";
import { grammarIssues } from "@/lib/writing";
import AiDraftBox, { type Draft } from "./AiDraftBox";

interface Props {
  template?: { id: string; title: string; description: string; categoryId: string; body: string; published: boolean };
  categories: { id: string; title: string }[];
  policy: PolicyConfig;
  /** Shows "✨ Draft with AI" (an API key is set and AI is on). */
  aiAvailable?: boolean;
}

const SEV = {
  high: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30",
  medium: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30",
  low: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30",
};

const STARTER_BODY = "Hi there,\n\n\n\nBest regards,\n{{your_name}}";

export default function TemplateEditor({ template, categories, policy, aiAvailable = false }: Props) {
  const [state, action] = useActionState(saveTemplate, undefined);
  const [title, setTitle] = useState(template?.title ?? "");
  const [description, setDescription] = useState(template?.description ?? "");
  const [categoryId, setCategoryId] = useState(template?.categoryId ?? categories[0]?.id ?? "");
  const [body, setBody] = useState(template?.body ?? STARTER_BODY);
  const [drafting, setDrafting] = useState(false);
  const [draftNote, setDraftNote] = useState<{ text: string; warn: boolean } | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  /** Fills the fields with an AI draft. Asks first when it would replace the admin's own text. */
  function applyDraft(d: Draft): boolean {
    const own = body.trim() && body !== STARTER_BODY && body !== template?.body;
    if (own && !window.confirm("Replace the title, description and message with the AI draft?")) return false;
    if (d.title) setTitle(d.title.slice(0, 120));
    if (d.description) setDescription(d.description.slice(0, 200));
    setBody(d.body);
    setDrafting(false);
    setDraftNote(
      d.issuesLeft
        ? { text: "AI draft filled in, but it still has policy issues (see the check). Fix them before saving.", warn: true }
        : { text: `AI draft filled in. Read it and change what you like, then save.${d.notes ? ` Note: ${d.notes}` : ""}`, warn: false },
    );
    return true;
  }

  const examples = useMemo(() => Object.fromEntries(Object.entries(VARIABLES).map(([k, v]) => [k, v.example])), []);
  const preview = fillTemplate(body, examples);
  const findings = useMemo(() => analyzeMessage(preview, [], policy).findings, [preview, policy]);
  const writing = useMemo(() => grammarIssues(preview).filter((g) => g.label !== "Unfilled placeholder"), [preview]);
  const unknownVars = [...new Set([...body.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]))].filter((v) => !VARIABLES[v]);

  function insertVar(name: string) {
    const ta = bodyRef.current;
    const token = `{{${name}}}`;
    if (!ta) return setBody((b) => b + token);
    const { selectionStart: s, selectionEnd: e } = ta;
    const next = body.slice(0, s) + token + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      ta.focus();
      ta.setSelectionRange(s + token.length, s + token.length);
    });
  }

  return (
    <form action={action} className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <input type="hidden" name="id" value={template?.id ?? ""} />

      <div className={`${cardCls} flex flex-col gap-5 p-5`}>
        {aiAvailable &&
          (drafting ? (
            <AiDraftBox
              categories={categories}
              categoryId={categoryId}
              onCategoryChange={setCategoryId}
              onDraft={applyDraft}
              onClose={() => setDrafting(false)}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-3">
              {draftNote && (
                <p
                  role="status"
                  className={`min-w-0 flex-1 basis-64 rounded-lg px-3 py-2 text-sm ${
                    draftNote.warn
                      ? "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200"
                      : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                  }`}
                >
                  {draftNote.text}
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  setDrafting(true);
                  setDraftNote(null);
                }}
                className={buttonCls("secondary")}
              >
                ✨ Draft with AI
              </button>
            </div>
          ))}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title">
            <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} className={inputCls} placeholder="e.g. Delivery message" />
          </Field>
          <Field label="Category">
            <select name="categoryId" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Short description" hint="Shown under the title in the template list.">
          <input name="description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} className={inputCls} placeholder="e.g. Clear delivery note with what's included." />
        </Field>

        <div>
          <span className="mb-1.5 block text-sm font-medium">Message</span>
          <div className="mb-2 flex flex-wrap gap-1.5">
            <span className="py-1 text-xs text-neutral-500">Insert a blank:</span>
            {Object.keys(VARIABLES).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => insertVar(v)}
                className="rounded-md bg-violet-50 px-2 py-1 text-xs font-medium text-violet-700 hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-300 dark:hover:bg-violet-500/20"
              >
                {variableLabel(v)}
              </button>
            ))}
          </div>
          <textarea
            ref={bodyRef}
            name="body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={16}
            required
            spellCheck
            className={`${inputCls} resize-y font-[inherit] leading-6`}
          />
          <p className="mt-1 text-xs text-neutral-500">
            Blanks look like <code className="rounded bg-neutral-100 px-1 dark:bg-neutral-800">{"{{your_name}}"}</code>. Users fill them in before
            copying the message.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="published" defaultChecked={template?.published ?? true} className="h-4 w-4 accent-emerald-600" />
          Published (visible on the public site)
        </label>

        <Alert state={state} />
        <div className="flex gap-2">
          <SubmitButton>{template ? "Save changes" : "Create template"}</SubmitButton>
          <Link href="/admin/templates" className={buttonCls("secondary")}>
            Cancel
          </Link>
        </div>
      </div>

      <div className="flex flex-col gap-4 xl:sticky xl:top-20">
        <div className={`${cardCls} p-4`}>
          <p className="mb-2 text-sm font-semibold">Policy check</p>
          {findings.length === 0 && writing.length === 0 && unknownVars.length === 0 ? (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              ✓ No issues. This template is safe to publish.
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {findings.map((f, i) => (
                <li key={`f${i}`} className={`rounded-lg px-3 py-2 text-xs ring-1 ring-inset ${SEV[f.severity]}`}>
                  <span className="font-semibold">“{f.match}”</span> · {f.label}
                </li>
              ))}
              {writing.map((w, i) => (
                <li
                  key={`w${i}`}
                  className="rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-700 ring-1 ring-inset ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30"
                >
                  <span className="font-semibold">“{w.match.trim() || "␣"}”</span> · {w.label}
                </li>
              ))}
              {unknownVars.map((v) => (
                <li key={v} className="rounded-lg bg-neutral-100 px-3 py-2 text-xs text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                  <span className="font-semibold">{`{{${v}}}`}</span> · New blank (will be labeled “{variableLabel(v)}”)
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={`${cardCls} p-4`}>
          <p className="mb-2 text-sm font-semibold">Preview with example values</p>
          <div className="whitespace-pre-wrap rounded-lg bg-neutral-50 p-3 text-sm leading-6 dark:bg-neutral-950">{preview}</div>
        </div>
      </div>
    </form>
  );
}
