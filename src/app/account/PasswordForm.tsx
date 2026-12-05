"use client";

import { useActionState, useEffect, useRef } from "react";
import { changePassword } from "../auth/actions";
import { Alert, Field, PasswordInput, SubmitButton } from "@/components/admin/ui";

export default function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, action] = useActionState(changePassword, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-4">
      {hasPassword && (
        <Field label="Current password">
          <PasswordInput name="current" autoComplete="current-password" required />
        </Field>
      )}
      <Field label="New password" hint="At least 8 characters.">
        <PasswordInput name="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label="Confirm new password">
        <PasswordInput name="confirm" autoComplete="new-password" minLength={8} required />
      </Field>
      <Alert state={state} />
      <div>
        <SubmitButton>{hasPassword ? "Update password" : "Set password"}</SubmitButton>
      </div>
    </form>
  );
}
