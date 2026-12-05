"use client";

import { useActionState } from "react";
import { setupFirstAdmin } from "../actions";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { inputCls } from "@/components/admin/styles";

export default function SetupForm() {
  const [state, action] = useActionState(setupFirstAdmin, undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      <Field label="Your name">
        <input name="name" autoComplete="name" className={inputCls} />
      </Field>
      <Field label="Email">
        <input name="email" type="email" autoComplete="username" required className={inputCls} />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className={inputCls} />
      </Field>
      <Field label="Confirm password">
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className={inputCls} />
      </Field>
      <Alert state={state} />
      <SubmitButton pendingText="Creating…" className="w-full">
        Create account
      </SubmitButton>
    </form>
  );
}
