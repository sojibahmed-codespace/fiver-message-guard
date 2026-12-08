import SiteHeader from "@/components/SiteHeader";
import { activeRules } from "@/lib/analyzer";
import { getPolicyConfig, getSettings } from "@/lib/data";
import { CATEGORY_INFO, patternKeywords, type Category } from "@/lib/rules";

/** Static page (ISR): the data is cached and admin edits revalidate it; this is only a safety net. */
export const revalidate = 3600;

export const metadata = { title: "Policy rules · Fiverr Message Guard" };

const SEV: Record<string, string> = {
  high: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300",
  medium: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  low: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
};

export default async function PolicyPage() {
  const [policy, settings] = await Promise.all([getPolicyConfig(), getSettings()]);
  const RULES = activeRules(policy);
  const customPhrases = new Map((policy.customRules ?? []).map((c) => [`custom-${c.id}`, c.phrases]));
  const categories = (Object.keys(CATEGORY_INFO) as Category[]).filter((c) => RULES.some((r) => r.category === c));
  return (
    <>
      <SiteHeader siteName={settings.siteName} />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight">Fiverr policy rules</h1>
        <p className="mt-3 text-neutral-600 dark:text-neutral-400">
          What the checker looks for, based on Fiverr&apos;s Terms of Service and Community Standards. Brand names (PayPal,
          WhatsApp, Gmail…) are also matched when obfuscated, e.g. <code>p a y p a l</code>, <code>p@ypal</code>,{" "}
          <code>what&apos;s app</code>.
        </p>

        <div className="mt-8 flex flex-col gap-8">
          {categories.map((cat) => (
            <section key={cat}>
              <h2 className="text-xl font-semibold">{CATEGORY_INFO[cat].title}</h2>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{CATEGORY_INFO[cat].description}</p>
              <div className="mt-3 flex flex-col gap-3">
                {RULES.filter((r) => r.category === cat).map((r) => {
                  const kws = customPhrases.get(r.id) ?? r.patterns.flatMap(patternKeywords);
                  return (
                    <div key={r.id} className="rounded-xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-neutral-900">
                      <div className="flex items-center gap-2">
                        <span className={`rounded px-2 py-0.5 text-[11px] font-semibold uppercase ${SEV[r.severity]}`}>{r.severity}</span>
                        <span className="font-semibold">{r.label}</span>
                      </div>
                      <p className="mt-2 text-sm">{r.reason}</p>
                      {kws.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {kws.map((k) => (
                            <code key={k} className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs dark:bg-neutral-800">{k}</code>
                          ))}
                        </div>
                      )}
                      <p className="mt-2 text-sm text-emerald-700 dark:text-emerald-400">
                        <span className="font-semibold">Instead: </span>{r.suggestion}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
