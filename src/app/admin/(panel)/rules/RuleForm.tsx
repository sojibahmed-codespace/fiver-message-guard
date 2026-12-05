"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveRule } from "../../actions";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { buttonCls, cardCls, inputCls } from "@/components/admin/styles";

interface Rule {
  id: number;
  label: string;
  phrases: string;
  severity: string;
  category: string;
  reason: string;
  suggestion: string;
  enabled: boolean;
}

export default function RuleForm({ rule, categories }: { rule?: Rule; categories: { id: string; title: string }[] }) {
  const [state, action] = useActionState(saveRule, undefined);
  return (
    <form action={action} className={`${cardCls} flex max-w-3xl flex-col gap-5 p-5`}>
      <input type="hidden" name="id" value={rule?.id ?? ""} />
      <Field label="Rule name" hint="Shown to users when a phrase matches, e.g. “Mentions a competitor”.">
        <input name="label" defaultValue={rule?.label} required maxLength={80} className={inputCls} />
      </Field>
      <Field label="Words or phrases to flag" hint="One per line (or separated by commas). Matching ignores upper/lower case.">
        <textarea name="phrases" defaultValue={rule?.phrases} required rows={6} className={`${inputCls} resize-y`} placeholder={"upwork\nfreelancer.com\nmy website"} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Risk level">
          <select name="severity" defaultValue={rule?.severity ?? "medium"} className={inputCls}>
            <option value="high">High: likely policy violation</option>
            <option value="medium">Medium: may be flagged</option>
            <option value="low">Low: worth a second look</option>
          </select>
        </Field>
        <Field label="Category">
          <select name="category" defaultValue={rule?.category ?? "offplatform"} className={inputCls}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Why it's a problem" hint="Optional. Explains the issue to the user.">
        <textarea name="reason" defaultValue={rule?.reason} rows={2} maxLength={300} className={`${inputCls} resize-y`} />
      </Field>
      <Field label="What to say instead" hint="Optional. Shown as the green suggestion.">
        <textarea name="suggestion" defaultValue={rule?.suggestion} rows={2} maxLength={300} className={`${inputCls} resize-y`} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="enabled" defaultChecked={rule?.enabled ?? true} className="h-4 w-4 accent-emerald-600" />
        Rule is active
      </label>
      <Alert state={state} />
      <div className="flex gap-2">
        <SubmitButton>{rule ? "Save rule" : "Add rule"}</SubmitButton>
        <Link href="/admin/rules" className={buttonCls("secondary")}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
