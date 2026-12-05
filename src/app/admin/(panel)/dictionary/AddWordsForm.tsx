"use client";

import { useActionState, useEffect, useRef } from "react";
import { addWords } from "../../actions";
import { Alert, SubmitButton } from "@/components/admin/ui";
import { inputCls } from "@/components/admin/styles";

export default function AddWordsForm() {
  const [state, action] = useActionState(addWords, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <input name="words" required placeholder="e.g. shopify, figma, elementor" className={`${inputCls} min-w-[220px] flex-1`} />
        <SubmitButton pendingText="Adding…">Add words</SubmitButton>
      </div>
      <Alert state={state} />
    </form>
  );
}
