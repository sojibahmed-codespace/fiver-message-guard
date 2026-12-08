"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { inputCls } from "@/components/admin/styles";
import { AI_MAX_MESSAGE } from "@/lib/ai/constants";
import { addExample } from "../../../ai-actions";

export default function AddExampleForm({ categories }: { categories: { id: string; title: string }[] }) {
  const [state, action] = useActionState(addExample, undefined);
  const [label, setLabel] = useState<"safe" | "risky">("risky");
  const formRef = useRef<HTMLFormElement>(null);

  // Start a fresh form after each saved example (keeps the chosen label).
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <Field label="Message">
        <textarea name="text" required rows={4} maxLength={AI_MAX_MESSAGE} placeholder="e.g. add me on the blue bird app, same name" className={`${inputCls} resize-y`} />
      </Field>

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Label</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["safe", "risky"] as const).map((v) => (
            <label
              key={v}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ring-1 ring-inset transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-500 ${
                label === v
                  ? v === "risky"
                    ? "bg-red-50 text-red-700 ring-red-300 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/40"
                    : "bg-emerald-50 text-emerald-700 ring-emerald-300 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/40"
                  : "text-neutral-600 ring-neutral-200 hover:bg-neutral-50 dark:text-neutral-300 dark:ring-neutral-700 dark:hover:bg-neutral-800"
              }`}
            >
              <input type="radio" name="label" value={v} checked={label === v} onChange={() => setLabel(v)} className="sr-only" />
              {v === "risky" ? "Risky" : "Safe"}
            </label>
          ))}
        </div>
      </fieldset>

      {label === "risky" && (
        <>
          <Field label="What makes it risky?">
            <select name="category" required defaultValue="" className={inputCls}>
              <option value="" disabled>
                Choose a category…
              </option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Safe version (optional)" hint="How the message should be written instead. Must pass the policy check.">
            <textarea name="safeVersion" rows={3} maxLength={AI_MAX_MESSAGE} placeholder="e.g. Let's keep chatting here on Fiverr." className={`${inputCls} resize-y`} />
          </Field>
        </>
      )}

      <Alert state={state} />
      <div>
        <SubmitButton pendingText="Adding…">Add example</SubmitButton>
      </div>
    </form>
  );
}
