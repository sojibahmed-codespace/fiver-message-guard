import Link from "next/link";
import { buttonCls, cardCls, inputCls } from "@/components/admin/styles";
import type { LogFilters, LogRow } from "@/lib/ai/admin";

/** Shared by the AI log and Examples pages (server components). */

export const KIND_LABEL: Record<LogRow["kind"], string> = {
  polish: "Polish",
  reply: "Reply",
  template: "Template",
  example: "Manual example",
};

const pill = "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap";

export function KindBadge({ kind }: { kind: LogRow["kind"] }) {
  const cls = {
    polish: "bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300",
    reply: "bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300",
    template: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300",
    example: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300",
  }[kind];
  return <span className={`${pill} ${cls}`}>{KIND_LABEL[kind]}</span>;
}

export function StatusBadge({ status }: { status: LogRow["status"] }) {
  const cls = {
    new: "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300",
    approved: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    rejected: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
  }[status];
  return <span className={`${pill} ${cls}`}>{status === "new" ? "New" : status === "approved" ? "Approved" : "Rejected"}</span>;
}

export function LabelBadge({ label }: { label: LogRow["label"] }) {
  if (!label) return null;
  return (
    <span
      className={`${pill} ${
        label === "risky"
          ? "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
          : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
      }`}
    >
      {label === "risky" ? "Risky" : "Safe"}
    </span>
  );
}

export function CheckMark({ passed }: { passed: boolean }) {
  return passed ? (
    <span className="text-xs text-emerald-700 dark:text-emerald-400" title="Passed the policy check">
      ✓ Passed
    </span>
  ) : (
    <span className="text-xs text-red-600 dark:text-red-400" title="Still had high or medium issues">
      ✗ Failed
    </span>
  );
}

export function RatingMark({ rating }: { rating: number | null }) {
  if (rating === 1) return <span title="Rated 👍">👍</span>;
  if (rating === -1) return <span title="Rated 👎">👎</span>;
  return <span className="text-xs text-neutral-400" title="Not rated">–</span>;
}

const dateFmt = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
export const formatDate = (d: Date) => `${dateFmt.format(d)} UTC`;

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------------ */
/* Filters                                                             */
/* ------------------------------------------------------------------ */

type FilterKey = "kind" | "status" | "rating" | "label";

const OPTIONS: Record<FilterKey, { label: string; all: string; values: [string, string][] }> = {
  kind: {
    label: "Kind",
    all: "All kinds",
    values: [
      ["polish", "Polish"],
      ["reply", "Reply"],
      ["template", "Template"],
      ["example", "Manual example"],
    ],
  },
  status: {
    label: "Status",
    all: "Any status",
    values: [
      ["new", "New"],
      ["approved", "Approved"],
      ["rejected", "Rejected"],
    ],
  },
  rating: {
    label: "Rating",
    all: "Any rating",
    values: [
      ["up", "👍"],
      ["down", "👎"],
      ["none", "Not rated"],
    ],
  },
  label: {
    label: "Label",
    all: "Any label",
    values: [
      ["safe", "Safe"],
      ["risky", "Risky"],
    ],
  },
};

/** A plain GET form, so the filters live in the URL and work without JavaScript. */
export function FilterBar({
  basePath,
  filters,
  fields,
  search = false,
}: {
  basePath: string;
  filters: LogFilters;
  fields: FilterKey[];
  search?: boolean;
}) {
  const active = fields.some((f) => filters[f]) || (search && filters.q);
  return (
    <form method="get" action={basePath} className={`${cardCls} mb-4 flex flex-wrap items-end gap-2 p-3`}>
      {fields.map((f) => (
        <label key={f} className="min-w-[8.5rem] flex-1 sm:flex-none">
          <span className="sr-only">{OPTIONS[f].label}</span>
          <select name={f} defaultValue={filters[f] ?? ""} className={inputCls}>
            <option value="">{OPTIONS[f].all}</option>
            {OPTIONS[f].values.map(([v, text]) => (
              <option key={v} value={v}>
                {text}
              </option>
            ))}
          </select>
        </label>
      ))}
      {search && (
        <label className="min-w-[12rem] flex-[2]">
          <span className="sr-only">Search</span>
          <input type="search" name="q" defaultValue={filters.q ?? ""} maxLength={200} placeholder="Search messages or emails…" className={inputCls} />
        </label>
      )}
      <div className="flex gap-2">
        <button type="submit" className={buttonCls("secondary")}>
          Filter
        </button>
        {active && (
          <Link href={basePath} className={buttonCls("ghost")}>
            Clear
          </Link>
        )}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* List and pagination                                                 */
/* ------------------------------------------------------------------ */

function Preview({ label, text, muted = false }: { label: string; text: string; muted?: boolean }) {
  return (
    <p className={`truncate text-sm ${muted ? "text-neutral-500" : ""}`}>
      <span className="mr-1.5 text-xs font-medium uppercase tracking-wide text-neutral-400">{label}</span>
      {oneLine(text) || <span className="text-neutral-400">(empty)</span>}
    </p>
  );
}

export function LogList({ rows, emptyText, showUser = true }: { rows: LogRow[]; emptyText: string; showUser?: boolean }) {
  if (!rows.length) return <div className={`${cardCls} p-8 text-center text-sm text-neutral-500`}>{emptyText}</div>;
  return (
    <div className={`${cardCls} overflow-hidden`}>
      <div className="hidden grid-cols-[9.5rem_minmax(0,1fr)_9rem] gap-4 border-b border-neutral-200 px-4 py-2 text-xs font-medium uppercase tracking-wide text-neutral-500 md:grid dark:border-neutral-800">
        <span>Date{showUser && " · user"}</span>
        <span>Message</span>
        <span className="text-right">Review</span>
      </div>
      <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
        {rows.map((r) => {
          const isExample = r.kind === "example";
          return (
            <li key={r.id}>
              <Link
                href={`/admin/ai/logs/${r.id}`}
                className="grid gap-2 px-4 py-3 transition hover:bg-neutral-50 md:grid-cols-[9.5rem_minmax(0,1fr)_9rem] md:gap-4 dark:hover:bg-neutral-800/50"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 md:block">
                  <p>{formatDate(r.createdAt)}</p>
                  {showUser && <p className="truncate md:mt-0.5">{r.email ?? "Deleted user"}</p>}
                  <p className="md:mt-1">
                    <KindBadge kind={r.kind} />
                  </p>
                </div>
                <div className="min-w-0">
                  <Preview label={isExample ? "Text" : r.kind === "template" ? "Ask" : "In"} text={r.input} muted={!isExample} />
                  {isExample ? (
                    r.output && <Preview label="Safe" text={r.output} />
                  ) : (
                    <Preview label={r.corrected ? "Fixed" : "Out"} text={r.corrected ?? r.output} />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end md:gap-1">
                  <div className="flex items-center gap-1.5">
                    <RatingMark rating={r.rating} />
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <LabelBadge label={r.label} />
                    {!isExample && <CheckMark passed={r.passedCheck || r.corrected !== null} />}
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Links keep every filter in the URL and only change the page. */
export function Pagination({
  basePath,
  filters,
  pages,
  total,
  noun,
  plural = `${noun}s`,
}: {
  basePath: string;
  filters: LogFilters;
  pages: number;
  total: number;
  noun: string;
  plural?: string;
}) {
  const href = (page: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v !== undefined && k !== "page") qs.set(k, String(v));
    if (page > 1) qs.set("page", String(page));
    const s = qs.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const page = Math.min(filters.page, pages);
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-500">
      <p>
        {total.toLocaleString("en-US")} {total === 1 ? noun : plural}
        {pages > 1 && ` · page ${page} of ${pages}`}
      </p>
      {pages > 1 && (
        <div className="flex gap-2">
          {page > 1 ? (
            <Link href={href(page - 1)} className={buttonCls("secondary")}>
              ← Newer
            </Link>
          ) : (
            <span className={`${buttonCls("secondary")} pointer-events-none opacity-50`}>← Newer</span>
          )}
          {page < pages ? (
            <Link href={href(page + 1)} className={buttonCls("secondary")}>
              Older →
            </Link>
          ) : (
            <span className={`${buttonCls("secondary")} pointer-events-none opacity-50`}>Older →</span>
          )}
        </div>
      )}
    </div>
  );
}
