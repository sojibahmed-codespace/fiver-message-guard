import { PageHeader } from "@/components/admin/styles";
import { cleanupOldLogs, listLogs, parseLogFilters } from "@/lib/ai/admin";
import { getAiSettings } from "@/lib/ai/config";
import { FilterBar, LogList, Pagination } from "../LogList";

export const dynamic = "force-dynamic";

const BASE = "/admin/ai/logs";

export default async function AiLogAdmin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters = parseLogFilters(params);
  const settings = await getAiSettings();
  // Privacy cleanup: at most once a day, when an admin opens this page (no cron needed).
  await cleanupOldLogs(settings).catch((err) => console.error("AI log cleanup failed:", err instanceof Error ? err.message : err));
  const { rows, total, pages } = await listLogs(filters);
  const filtered = !!(filters.kind || filters.status || filters.rating || filters.q);

  return (
    <>
      <PageHeader
        title="AI log"
        description={`Everything the AI wrote. Approve the good answers to teach the AI your style. Entries still waiting for review are deleted after ${settings.logRetentionDays} days.`}
      />
      {params.deleted && (
        <p role="status" className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          Entry deleted.
        </p>
      )}
      <FilterBar basePath={BASE} filters={filters} fields={["kind", "status", "rating"]} search />
      <LogList
        rows={rows}
        emptyText={filtered ? "Nothing matches these filters." : "No AI requests yet. They show up here when someone uses “Polish with AI” or the reply assistant."}
      />
      <Pagination basePath={BASE} filters={filters} pages={pages} total={total} noun="entry" plural="entries" />
    </>
  );
}
