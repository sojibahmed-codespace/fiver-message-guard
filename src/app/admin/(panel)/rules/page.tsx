import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ConfirmForm } from "@/components/admin/ui";
import { PageHeader, buttonCls, cardCls } from "@/components/admin/styles";
import { getDisabledRuleIds, splitPhrases } from "@/lib/data";
import { CATEGORY_INFO, RULES, patternKeywords, type Category } from "@/lib/rules";
import { deleteRule, toggleBuiltInRule, toggleCustomRule } from "../../actions";

const SEV: Record<string, string> = {
  high: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30",
  medium: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30",
  low: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30",
};

function Toggle({ on, label }: { on: boolean; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`relative h-6 w-10 shrink-0 rounded-full transition ${on ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

export default async function RulesAdmin({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const db = await getDb();
  const [custom, disabled] = await Promise.all([
    db.select().from(schema.customRules).orderBy(asc(schema.customRules.createdAt)),
    getDisabledRuleIds(),
  ]);
  const off = new Set(disabled);

  return (
    <>
      <PageHeader
        title="Policy rules"
        description="What the checker flags. Add your own words and phrases, or turn built-in rules off."
        actions={
          <Link href="/admin/rules/new" className={buttonCls("primary")}>
            + Add blocked phrase
          </Link>
        }
      />
      {saved && (
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          Rule saved. The checker uses it right away.
        </p>
      )}

      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Your rules</h2>
      <div className={`${cardCls} mb-8 overflow-hidden`}>
        {custom.length === 0 ? (
          <p className="p-8 text-center text-sm text-neutral-500">
            No custom rules yet. Add words or phrases you want the checker to flag.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {custom.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                <form action={toggleCustomRule}>
                  <input type="hidden" name="id" value={r.id} />
                  <Toggle on={r.enabled} label={`Turn ${r.label} ${r.enabled ? "off" : "on"}`} />
                </form>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{r.label}</span>
                    <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset ${SEV[r.severity]}`}>{r.severity}</span>
                  </div>
                  <p className="truncate text-xs text-neutral-500">{splitPhrases(r.phrases).join(", ")}</p>
                </div>
                <Link href={`/admin/rules/${r.id}`} className={buttonCls("ghost")}>
                  Edit
                </Link>
                <ConfirmForm action={deleteRule} fields={{ id: r.id }} message={`Delete the rule “${r.label}”?`}>
                  <button className={`${buttonCls("ghost")} text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10`}>Delete</button>
                </ConfirmForm>
              </li>
            ))}
          </ul>
        )}
      </div>

      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Built-in rules</h2>
      <div className="flex flex-col gap-6">
        {(Object.keys(CATEGORY_INFO) as Category[]).map((cat) => {
          const rules = RULES.filter((r) => r.category === cat);
          if (!rules.length) return null;
          return (
            <div key={cat} className={`${cardCls} overflow-hidden`}>
              <div className="border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
                <p className="font-semibold">{CATEGORY_INFO[cat].title}</p>
                <p className="text-xs text-neutral-500">{CATEGORY_INFO[cat].description}</p>
              </div>
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {rules.map((r) => {
                  const on = !off.has(r.id);
                  const kws = r.patterns.flatMap(patternKeywords);
                  return (
                    <li key={r.id} className={`flex items-center gap-3 px-4 py-3 ${on ? "" : "opacity-60"}`}>
                      <form action={toggleBuiltInRule}>
                        <input type="hidden" name="ruleId" value={r.id} />
                        <Toggle on={on} label={`Turn ${r.label} ${on ? "off" : "on"}`} />
                      </form>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">{r.label}</span>
                          <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset ${SEV[r.severity]}`}>
                            {r.severity}
                          </span>
                        </div>
                        <p className="truncate text-xs text-neutral-500">{kws.length ? kws.slice(0, 14).join(", ") + (kws.length > 14 ? "…" : "") : r.reason}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}
