"use client";

import { useActionState } from "react";
import { Alert, SubmitButton } from "@/components/admin/ui";
import { updateStyleGuideToDefault } from "../../ai-actions";

/**
 * Shown when the saved style guide is an unedited older default. Updating is the admin's choice.
 * Always mounted, so the success message stays after the page refreshes (when it is no longer outdated).
 */
export default function StyleGuideUpdate({ outdated, newDefault }: { outdated: boolean; newDefault: string }) {
  const [state, action] = useActionState(updateStyleGuideToDefault, undefined);
  if (state?.ok && !outdated) return <div className="mb-6 max-w-3xl"><Alert state={state} /></div>;
  if (!outdated) return null;
  return (
    <section className="mb-6 max-w-3xl rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm dark:border-amber-500/30 dark:bg-amber-500/10">
      <h2 className="font-semibold text-amber-900 dark:text-amber-200">A new default style guide is available</h2>
      <p className="mt-1 text-amber-900/80 dark:text-amber-200/80">
        Your saved style guide is the old default, with no edits of your own. The new one has updated message rules.
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer text-amber-900 underline-offset-2 hover:underline dark:text-amber-200">Show the new style guide</summary>
        <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-3 font-sans text-xs text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
          {newDefault}
        </pre>
      </details>
      <form action={action} className="mt-3 flex flex-col gap-2">
        <Alert state={state} />
        <div>
          <SubmitButton pendingText="Updating…">Update to the new default style guide</SubmitButton>
        </div>
      </form>
    </section>
  );
}
