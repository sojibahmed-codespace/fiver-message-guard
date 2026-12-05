"use client";

import { useActionState } from "react";
import { saveSettings } from "../../actions";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { cardCls, inputCls } from "@/components/admin/styles";
import type { SiteSettings } from "@/lib/data";

export default function SettingsForm({ settings }: { settings: SiteSettings }) {
  const [state, action] = useActionState(saveSettings, undefined);
  return (
    <form action={action} className={`${cardCls} flex max-w-3xl flex-col gap-5 p-5`}>
      <Field label="Site name" hint="Shown in the header next to the logo.">
        <input name="siteName" defaultValue={settings.siteName} maxLength={60} className={inputCls} />
      </Field>
      <Field label="Homepage headline">
        <input name="heroTitle" defaultValue={settings.heroTitle} maxLength={120} className={inputCls} />
      </Field>
      <Field label="Homepage subheading">
        <textarea name="heroSubtitle" defaultValue={settings.heroSubtitle} rows={2} maxLength={300} className={`${inputCls} resize-y`} />
      </Field>
      <Field label="Templates page introduction">
        <textarea name="templatesIntro" defaultValue={settings.templatesIntro} rows={3} maxLength={400} className={`${inputCls} resize-y`} />
      </Field>
      <Alert state={state} />
      <div>
        <SubmitButton>Save settings</SubmitButton>
      </div>
    </form>
  );
}
