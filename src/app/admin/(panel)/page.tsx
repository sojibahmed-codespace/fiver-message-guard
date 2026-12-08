import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { PageHeader, buttonCls, cardCls } from "@/components/admin/styles";
import { getDisabledRuleIds } from "@/lib/data";
import { getAiStats } from "@/lib/ai/admin";
import { getAiSettings } from "@/lib/ai/config";
import { TRAINING_GOAL, getTrainingCounts } from "@/lib/ai/training";
import { RULES } from "@/lib/rules";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const db = await getDb();
  const [[t], [p], [c], [r], [d], disabled, ai, aiSettings, training] = await Promise.all([
    db.select({ n: count() }).from(schema.templates),
    db.select({ n: count() }).from(schema.templates).where(eq(schema.templates.published, true)),
    db.select({ n: count() }).from(schema.categories),
    db.select({ n: count() }).from(schema.customRules),
    db.select({ n: count() }).from(schema.dictionaryWords),
    getDisabledRuleIds(),
    getAiStats(),
    getAiSettings(),
    getTrainingCounts(),
  ]);

  const stats = [
    { label: "Templates", value: t.n, sub: `${p.n} published`, href: "/admin/templates" },
    { label: "Categories", value: c.n, sub: "Template groups", href: "/admin/categories" },
    { label: "Policy rules", value: RULES.length - disabled.length + r.n, sub: `${r.n} custom · ${disabled.length} turned off`, href: "/admin/rules" },
    { label: "Dictionary words", value: d.n, sub: "Never marked misspelled", href: "/admin/dictionary" },
  ];

  const aiStats = [
    {
      label: "AI requests today",
      value: ai.requestsToday.toLocaleString("en-US"),
      sub: `of ${aiSettings.siteDailyLimit.toLocaleString("en-US")} allowed${aiSettings.enabled ? "" : " · AI is off"}`,
      href: "/admin/ai",
    },
    {
      label: "👍 rate (30 days)",
      value: ai.thumbsUpRate === null ? "–" : `${ai.thumbsUpRate}%`,
      sub: ai.rated ? `${ai.rated} rated answer${ai.rated === 1 ? "" : "s"}` : "No ratings yet",
      href: "/admin/ai/logs?rating=down",
    },
    { label: "Waiting for review", value: ai.waiting.toLocaleString("en-US"), sub: "New AI answers", href: "/admin/ai/logs?status=new" },
    {
      label: "Ready for training",
      value: training.lines.toLocaleString("en-US"),
      sub: `of ${TRAINING_GOAL} examples for our own model`,
      href: "/admin/ai/examples",
    },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Everything on the public site is managed here."
        actions={
          <Link href="/admin/templates/new" className={buttonCls("primary")}>
            + New template
          </Link>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className={`${cardCls} p-5 transition hover:border-emerald-300 dark:hover:border-emerald-500/40`}>
            <p className="text-sm text-neutral-500">{s.label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{s.value}</p>
            <p className="mt-1 text-xs text-neutral-500">{s.sub}</p>
          </Link>
        ))}
      </div>

      <h2 className="mb-3 mt-8 text-sm font-semibold uppercase tracking-wide text-neutral-500">AI</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {aiStats.map((s) => (
          <Link key={s.label} href={s.href} className={`${cardCls} p-5 transition hover:border-emerald-300 dark:hover:border-emerald-500/40`}>
            <p className="text-sm text-neutral-500">{s.label}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{s.value}</p>
            <p className="mt-1 text-xs text-neutral-500">{s.sub}</p>
          </Link>
        ))}
      </div>

      <div className={`${cardCls} mt-6 p-5`}>
        <h2 className="font-semibold">Quick actions</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/admin/templates/new" className={buttonCls("secondary")}>Add a template</Link>
          <Link href="/admin/rules/new" className={buttonCls("secondary")}>Add a blocked phrase</Link>
          <Link href="/admin/dictionary" className={buttonCls("secondary")}>Add dictionary words</Link>
          <Link href="/admin/settings" className={buttonCls("secondary")}>Edit homepage text</Link>
          <Link href="/admin/ai/logs?status=new" className={buttonCls("secondary")}>Review AI answers</Link>
        </div>
      </div>
    </>
  );
}
