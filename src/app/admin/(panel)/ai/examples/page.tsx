import Link from "next/link";
import { PageHeader, buttonCls, cardCls } from "@/components/admin/styles";
import { listLogs, parseLogFilters } from "@/lib/ai/admin";
import { TRAINING_GOAL, getTrainingCounts } from "@/lib/ai/training";
import { CATEGORY_INFO, type Category } from "@/lib/rules";
import { FilterBar, LogList, Pagination } from "../LogList";
import AddExampleForm from "./AddExampleForm";

export const dynamic = "force-dynamic";

const BASE = "/admin/ai/examples";

export default async function ExamplesAdmin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters = { ...parseLogFilters(params), status: "approved" as const, rating: undefined, q: undefined };
  const [{ rows, total, pages }, counts] = await Promise.all([listLogs(filters), getTrainingCounts()]);
  const pct = Math.min(100, Math.round((counts.lines / TRAINING_GOAL) * 100));
  const categories = (Object.keys(CATEGORY_INFO) as Category[]).map((id) => ({ id, title: CATEGORY_INFO[id].title }));

  const cards = [
    { label: "Examples", value: counts.examples, sub: "Approved answers and your own examples" },
    { label: "Safe", value: counts.safe, sub: "Training lines labeled safe" },
    { label: "Risky", value: counts.risky, sub: "Training lines labeled risky" },
  ];

  return (
    <>
      <PageHeader
        title="Examples"
        description="Approved AI answers and your own examples. They teach the AI your style and become training data for our own model."
        actions={
          <a href="/admin/ai/export" download className={buttonCls("primary")}>
            ↓ Download training file (.jsonl)
          </a>
        }
      />
      {params.deleted && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          Entry deleted.
        </p>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className={`${cardCls} p-5`}>
            <p className="text-sm text-neutral-500">{c.label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{c.value.toLocaleString("en-US")}</p>
            <p className="mt-1 text-xs text-neutral-500">{c.sub}</p>
          </div>
        ))}
        <div className={`${cardCls} p-5`}>
          <p className="text-sm text-neutral-500">Ready for our own model</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">
            {counts.lines.toLocaleString("en-US")}
            <span className="text-base font-normal text-neutral-500"> / {TRAINING_GOAL} examples</span>
          </p>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"
            role="progressbar"
            aria-label="Progress toward the training goal"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 xl:order-1">
          <FilterBar basePath={BASE} filters={filters} fields={["kind", "label"]} />
          <LogList
            rows={rows}
            emptyText={
              filters.kind || filters.label
                ? "Nothing matches these filters."
                : "No examples yet. Approve good answers in the AI log, or add your own example."
            }
          />
          <Pagination basePath={BASE} filters={{ ...filters, status: undefined }} pages={pages} total={total} noun="example" />
        </div>
        <section className={`${cardCls} p-5 xl:sticky xl:top-20 xl:order-2`}>
          <h2 className="font-semibold">Add example</h2>
          <p className="mb-4 mt-1 text-xs text-neutral-500">
            Use this when the rules missed a tricky message (“find me on the blue bird app”) or flagged a safe message by mistake.{" "}
            <Link href="/admin/ai/logs?status=new" className="text-emerald-700 underline-offset-2 hover:underline dark:text-emerald-400">
              Review new AI answers
            </Link>
          </p>
          <AddExampleForm categories={categories} />
        </section>
      </div>
    </>
  );
}
