"use client";

import { useActionState, useEffect, useRef } from "react";
import { createCategory, deleteCategory } from "../../actions";
import { Alert, SubmitButton } from "@/components/admin/ui";
import { buttonCls, inputCls } from "@/components/admin/styles";

export function AddCategoryForm() {
  const [state, action] = useActionState(createCategory, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <input name="title" required placeholder="New category name, e.g. Pricing questions" className={`${inputCls} min-w-[220px] flex-1`} />
        <SubmitButton pendingText="Adding…">+ Add category</SubmitButton>
      </div>
      <Alert state={state} />
    </form>
  );
}

export function DeleteCategoryButton({ id, title }: { id: string; title: string }) {
  const [state, action] = useActionState(deleteCategory, undefined);
  useEffect(() => {
    if (state?.error) window.alert(state.error);
  }, [state]);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(`Delete the category “${title}”?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className={`${buttonCls("ghost")} text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10`}>Delete</button>
    </form>
  );
}
