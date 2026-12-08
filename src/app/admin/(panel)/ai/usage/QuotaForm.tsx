"use client";

import { useActionState } from "react";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { inputCls } from "@/components/admin/styles";
import { AI_SETTINGS_LIMITS } from "@/lib/ai/constants";
import { saveAiQuota } from "../../../ai-actions";

type Key = "freeRpm" | "freeRpd" | "freeTpm";

const FIELDS: { name: Key; label: string; hint: string }[] = [
  { name: "freeRpm", label: "Requests per minute", hint: "RPM" },
  { name: "freeRpd", label: "Requests per day", hint: "RPD, resets at midnight Pacific" },
  { name: "freeTpm", label: "Tokens per minute", hint: "TPM, input + output" },
];

export default function QuotaForm({ values }: { values: Record<Key, number> }) {
  const [state, action] = useActionState(saveAiQuota, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {FIELDS.map((f) => {
          const { min, max } = AI_SETTINGS_LIMITS[f.name];
          return (
            <Field key={f.name} label={f.label} hint={f.hint}>
              <input
                name={f.name}
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                step={1}
                required
                defaultValue={values[f.name]}
                className={inputCls}
              />
            </Field>
          );
        })}
      </div>
      <Alert state={state} />
      <div>
        <SubmitButton>Save limits</SubmitButton>
      </div>
    </form>
  );
}
