"use client";

import { useState, useTransition } from "react";
import { buttonCls } from "@/components/admin/styles";
import { testAiConnection, type TestResult } from "../../ai-actions";

export default function TestConnection({ disabled }: { disabled: boolean }) {
  const [result, setResult] = useState<TestResult | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={disabled || pending}
          onClick={() =>
            start(async () => {
              setResult(null);
              try {
                setResult(await testAiConnection());
              } catch {
                setResult({ ok: false, error: "Couldn't run the test. Check your connection and try again." });
              }
            })
          }
          className={buttonCls("secondary")}
        >
          {pending ? "Testing…" : "Test connection"}
        </button>
        <span className="text-xs text-neutral-500">Sends a tiny prompt. Counts as 1 request.</span>
      </div>
      {result && (
        <p
          role={result.ok ? "status" : "alert"}
          className={`rounded-lg px-3 py-2 text-sm break-words ${
            result.ok
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
          }`}
        >
          {result.ok ? `✓ OK. ${result.model} answered in ${(result.ms / 1000).toFixed(1)}s.` : result.error}
        </p>
      )}
    </div>
  );
}
