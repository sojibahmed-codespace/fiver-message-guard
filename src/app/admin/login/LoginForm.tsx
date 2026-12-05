"use client";

import { useActionState, useState } from "react";
import { login } from "../actions";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { inputCls } from "@/components/admin/styles";

export default function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(login, undefined);
  // Controlled so the email stays filled in after a failed attempt.
  const [email, setEmail] = useState("");
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      <Field label="Email">
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={inputCls}
        />
      </Field>
      <Field label="Password">
        <input name="password" type="password" autoComplete="current-password" required className={inputCls} />
      </Field>
      <Alert state={state} />
      <SubmitButton pendingText="Signing in…" className="w-full">
        Sign in
      </SubmitButton>
    </form>
  );
}
