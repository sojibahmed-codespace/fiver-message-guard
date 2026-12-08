"use client";

import { useActionState, useState } from "react";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { cardCls, inputCls } from "@/components/admin/styles";
import type { AiSettings } from "@/lib/ai/config";
import { AI_SETTINGS_LIMITS } from "@/lib/ai/constants";
import { saveAiSettings } from "../../ai-actions";

type NumberKey = "perUserDailyLimit" | "siteDailyLimit" | "maxExamples" | "logRetentionDays" | "userKeySafetyCap";
const STYLE_MAX = AI_SETTINGS_LIMITS.styleGuide.max;

function NumberField({ name, label, hint, value }: { name: NumberKey; label: string; hint: string; value: number }) {
  const { min, max } = AI_SETTINGS_LIMITS[name];
  return (
    <Field label={label} hint={`${hint} (${min}–${max.toLocaleString("en-US")})`}>
      <input name={name} type="number" inputMode="numeric" min={min} max={max} step={1} required defaultValue={value} className={inputCls} />
    </Field>
  );
}

function Switch({
  name,
  checked,
  onChange,
  disabled,
  title,
  hint,
}: {
  name: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  title: string;
  hint: string;
}) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
      {/*
        The value is sent by a hidden input: React resets the form after the action runs, which
        would put a checkbox back to its first state while the switch still shows the new one.
      */}
      <input type="hidden" name={name} value={checked && !disabled ? "on" : ""} />
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500/40 ${
          checked ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"
        }`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
      </span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-neutral-500">{hint}</span>
      </span>
    </label>
  );
}

export default function AiSettingsForm({
  settings,
  keysSecret,
  usersWithKeys,
}: {
  settings: AiSettings;
  /** Whether AI_KEYS_SECRET is set and valid (own keys need it). */
  keysSecret: "ok" | "missing" | "invalid";
  /** How many users saved their own key (a count only). */
  usersWithKeys: number;
}) {
  const [state, action] = useActionState(saveAiSettings, undefined);
  const [enabled, setEnabled] = useState(settings.enabled);
  const [allowKeys, setAllowKeys] = useState(settings.allowUserKeys);
  const [requireKeys, setRequireKeys] = useState(settings.requireUserKeys);
  const [style, setStyle] = useState(settings.styleGuide);

  return (
    <form action={action} className={`${cardCls} flex max-w-3xl flex-col gap-5 p-5`}>
      <Switch
        name="enabled"
        checked={enabled}
        onChange={setEnabled}
        title={`AI features ${enabled ? "on" : "off"}`}
        hint="When off, the “Polish with AI” button and the reply assistant are hidden on the site. Everything else keeps working."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField name="perUserDailyLimit" label="Uses per user per day" hint="Admins have no per-user limit" value={settings.perUserDailyLimit} />
        <NumberField name="siteDailyLimit" label="Uses for the whole site per day" hint="Protects your free quota" value={settings.siteDailyLimit} />
        <NumberField name="maxExamples" label="Examples per prompt" hint="Approved answers shown to the AI as style examples" value={settings.maxExamples} />
        <NumberField name="logRetentionDays" label="Days to keep unreviewed logs" hint="Approved and rejected logs are kept" value={settings.logRetentionDays} />
      </div>

      <fieldset className="flex flex-col gap-4 border-t border-neutral-200 pt-5 dark:border-neutral-800">
        <legend className="sr-only">Users&apos; own AI keys</legend>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">Users&apos; own AI keys</h3>
          <span className="text-xs text-neutral-500">
            {usersWithKeys.toLocaleString("en-US")} {usersWithKeys === 1 ? "user has" : "users have"} their own key
          </span>
        </div>
        {keysSecret !== "ok" && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            {keysSecret === "missing" ? "AI_KEYS_SECRET is not set" : "AI_KEYS_SECRET is not valid (it must be base64 of 32 bytes)"}, so users can&apos;t add
            their own key and saved keys aren&apos;t used. Generate one with <code className="font-mono">openssl rand -base64 32</code>, add it to your env
            vars and restart. Never change it once users have saved keys.
          </p>
        )}
        <Switch
          name="allowUserKeys"
          checked={allowKeys}
          onChange={setAllowKeys}
          title="Let users add their own AI key"
          hint="On their account page. Requests with their own key don't count toward your daily limits or your quota."
        />
        <Switch
          name="requireUserKeys"
          checked={allowKeys && requireKeys}
          onChange={setRequireKeys}
          disabled={!allowKeys}
          title="Require own keys"
          hint="The site key is then only for admins. Other users see “Add your own key to use AI”."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            name="userKeySafetyCap"
            label="Safety cap for own keys"
            hint="Requests per user per day with their own key"
            value={settings.userKeySafetyCap}
          />
        </div>
      </fieldset>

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
