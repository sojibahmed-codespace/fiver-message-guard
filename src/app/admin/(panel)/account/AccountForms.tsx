"use client";

import { useActionState, useEffect, useRef } from "react";
import { addAdmin, changePassword } from "../../actions";
import { Alert, Field, SubmitButton } from "@/components/admin/ui";
import { inputCls } from "@/components/admin/styles";

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePassword, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-4">
      <Field label="Current password">
        <input name="current" type="password" autoComplete="current-password" required className={inputCls} />
      </Field>
      <Field label="New password" hint="At least 8 characters.">
        <input name="password" type="password" autoComplete="new-password" minLength={8} required className={inputCls} />
      </Field>
      <Field label="Confirm new password">
        <input name="confirm" type="password" autoComplete="new-password" minLength={8} required className={inputCls} />
      </Field>
      <Alert state={state} />
      <div>
        <SubmitButton>Update password</SubmitButton>
      </div>
    </form>
  );
}

export function AddAdminForm() {
  const [state, action] = useActionState(addAdmin, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <input name="name" placeholder="Name" className={inputCls} />
        <input name="email" type="email" required placeholder="Email" className={inputCls} />
      </div>
      <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Temporary password (8+ characters)" className={inputCls} />
      <Alert state={state} />
      <div>
        <SubmitButton pendingText="Adding…">Add admin</SubmitButton>
      </div>
    </form>
  );
}
