"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { Alert } from "@/components/admin/ui";
import { buttonCls, inputCls } from "@/components/admin/styles";
import { analyzeMessage, type Finding, type PolicyConfig } from "@/lib/analyzer";
import { reviewLog } from "../../../../ai-actions";

const SEV = {
  high: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30",
  medium: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30",
  low: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30",
};

/** The analyzer's findings as a short list (same look as the template editor). */
export function FindingList({ findings, cleanText = "✓ No issues. Passes the policy check." }: { findings: Finding[]; cleanText?: string }) {
  if (!findings.length) {
    return <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{cleanText}</p>;
  }
  return (
    <ul className="flex flex-col gap-1.5">
      {findings.map((f, i) => (
        <li key={i} className={`rounded-lg px-3 py-2 text-xs ring-1 ring-inset ${SEV[f.severity]}`}>
          <span className="font-semibold">“{f.match}”</span> · {f.label} <span className="capitalize opacity-75">({f.severity})</span>
        </li>
      ))}
    </ul>
  );
}

function Submit({ decision, children, variant = "secondary", disabled }: { decision: string; children: React.ReactNode; variant?: "primary" | "secondary" | "danger"; disabled?: boolean }) {
  const { pending, data } = useFormStatus();
  const mine = pending && data?.get("decision") === decision;
  return (
    <button
      type="submit"
      // The submitter's own name/value doesn't reach the action's FormData, so set a hidden field first.
      onClick={(e) => {
        const field = e.currentTarget.form?.elements.namedItem("decision");
        if (field instanceof HTMLInputElement) field.value = decision;
      }}
      disabled={pending || disabled}
      className={buttonCls(variant)}
    >
      {mine ? "Saving…" : children}
    </button>
  );
}

interface Props {
  id: number;
  kind: "polish" | "reply" | "template" | "example";
  status: "new" | "approved" | "rejected";
  /** The text to start editing from: the corrected text, or else the AI output. */
  text: string;
  /** The stored answer passes the policy check (or was corrected, which must pass). */
  passes: boolean;
  policy: PolicyConfig;
}

export default function LogReview({ id, kind, status, text, passes, policy }: Props) {
  const [state, action] = useActionState(reviewLog, undefined);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  const findings = useMemo(() => (editing ? analyzeMessage(draft, [], policy).findings : []), [editing, draft, policy]);
  const blocked = findings.some((f) => f.severity !== "low");
  const canEdit = kind !== "example";

  // Close the editor once the corrected version is saved.
  useEffect(() => {
    if (state?.ok) setEditing(false);
  }, [state]);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" defaultValue="" />
      {editing && (
        <div className="flex flex-col gap-3">
          <label htmlFor="corrected" className="text-sm font-medium">
            Your corrected version
          </label>
          <textarea
            id="corrected"
            name="corrected"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={10}
            maxLength={8000}
            className={`${inputCls} resize-y leading-6 [field-sizing:content] min-h-40`}
          />
          <div>
            <p className="mb-1.5 text-xs font-medium text-neutral-500">Policy check (live)</p>
            <FindingList findings={findings} />
          </div>
        </div>
      )}

      <Alert state={state} />

      <div className="flex flex-wrap gap-2">
        {editing ? (
          <>
            <Submit decision="correct" variant="primary" disabled={blocked || !draft.trim()}>
              Save &amp; approve
            </Submit>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setDraft(text);
              }}
              className={buttonCls("ghost")}
            >
              Cancel
            </button>
          </>
        ) : (
          <>
            {status !== "approved" && (
              <Submit decision="approve" variant="primary" disabled={!passes}>
                ✓ Approve
              </Submit>
            )}
            {canEdit && (
              <button type="button" onClick={() => setEditing(true)} className={buttonCls(status === "approved" || !passes ? "primary" : "secondary")}>
                ✎ Edit &amp; approve
              </button>
            )}
            {status !== "rejected" && <Submit decision="reject">✗ Reject</Submit>}
          </>
        )}
      </div>
      {!editing && !passes && status !== "approved" && (
        <p className="text-xs text-neutral-500">This answer didn&apos;t pass the policy check, so it can&apos;t be approved as it is. Use Edit &amp; approve to fix it.</p>
      )}
      {editing && blocked && <p className="text-xs text-neutral-500">Fix the high and medium issues above to approve.</p>}
    </form>
  );
}
