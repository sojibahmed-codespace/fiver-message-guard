"use client";

import { useActionState, useState } from "react";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { cardCls, inputCls } from "@/components/admin/styles";
import type { AiSettings } from "@/lib/ai/config";
import { AI_SETTINGS_LIMITS } from "@/lib/ai/constants";
import { saveAiSettings } from "../../ai-actions";

type NumberKey = "perUserDailyLimit" | "siteDailyLimit" | "maxExamples" | "logRetentionDays";
const STYLE_MAX = AI_SETTINGS_LIMITS.styleGuide.max;

function NumberField({ name, label, hint, value }: { name: NumberKey; label: string; hint: string; value: number }) {
  const { min, max } = AI_SETTINGS_LIMITS[name];
  return (
    <Field label={label} hint={`${hint} (${min}–${max.toLocaleString("en-US")})`}>
      <input name={name} type="number" inputMode="numeric" min={min} max={max} step={1} required defaultValue={value} className={inputCls} />
    </Field>
  );
}

export default function AiSettingsForm({ settings }: { settings: AiSettings }) {
  const [state, action] = useActionState(saveAiSettings, undefined);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [style, setStyle] = useState(settings.styleGuide);

  return (
    <form action={action} className={`${cardCls} flex max-w-3xl flex-col gap-5 p-5`}>
      <label className="flex cursor-pointer items-start gap-3">
        <input type="checkbox" name="enabled" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="peer sr-only" />
        <span
          aria-hidden="true"
          className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500/40 ${
            enabled ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"
          }`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${enabled ? "left-[18px]" : "left-0.5"}`} />
        </span>
        <span>
          <span className="block text-sm font-medium">AI features {enabled ? "on" : "off"}</span>
          <span className="block text-xs text-neutral-500">
            When off, the “Polish with AI” button and the reply assistant are hidden on the site. Everything else keeps working.
          </span>
        </span>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField name="perUserDailyLimit" label="Uses per user per day" hint="Admins have no per-user limit" value={settings.perUserDailyLimit} />
        <NumberField name="siteDailyLimit" label="Uses for the whole site per day" hint="Protects your free quota" value={settings.siteDailyLimit} />
        <NumberField name="maxExamples" label="Examples per prompt" hint="Approved answers shown to the AI as style examples" value={settings.maxExamples} />
        <NumberField name="logRetentionDays" label="Days to keep unreviewed logs" hint="Approved and rejected logs are kept" value={settings.logRetentionDays} />
      </div>

      <Field label="Style guide" hint={`${style.length.toLocaleString("en-US")} / ${STYLE_MAX.toLocaleString("en-US")} characters. Added to every AI prompt.`}>
        <textarea
          name="styleGuide"
          value={style}
          onChange={(e) => setStyle(e.target.value)}
          rows={5}
          maxLength={STYLE_MAX}
          placeholder="e.g. Friendly and short. Sign off with 'Best regards'."
          className={`${inputCls} resize-y`}
        />
      </Field>

      <Alert state={state} />
      <div>
        <SubmitButton>Save AI settings</SubmitButton>
      </div>
    </form>
  );
}
