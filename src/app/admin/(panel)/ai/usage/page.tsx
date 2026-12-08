import { PageHeader, cardCls } from "@/components/admin/styles";
import { getAiSettings, getAiStatus } from "@/lib/ai/config";
import { getSiteUsageToday } from "@/lib/ai/admin";
import { USAGE_KINDS, getUsageDashboard, type UsageDay } from "@/lib/ai/usage";
import LocalTime from "./LocalTime";
import QuotaForm from "./QuotaForm";

export const dynamic = "force-dynamic";

const fmt = (v: number) => v.toLocaleString("en-US");
const pctOf = (used: number, limit: number) => Math.round((used / Math.max(1, limit)) * 100);
const WARN_AT = 80;

const KIND_LABEL: Record<string, string> = { polish: "Polish", reply: "Reply", template: "Template" };

export default async function AiUsagePage() {
  const [u, settings, siteUsed] = await Promise.all([getUsageDashboard(), getAiSettings(), getSiteUsageToday()]);
  const status = getAiStatus();

  const rpd = pctOf(u.requestsToday, settings.freeRpd);
  const rpm = pctOf(u.requestsLastMinute, settings.freeRpm);
  const tpm = pctOf(u.tokensLastMinute, settings.freeTpm);
  const warnings = [
    rpd >= WARN_AT && `Requests today are at ${rpd}% of your daily limit (${fmt(u.requestsToday)} of ${fmt(settings.freeRpd)}).`,
    rpm >= WARN_AT && `Requests in the last minute are at ${rpm}% of your per-minute limit.`,
    tpm >= WARN_AT && `Tokens in the last minute are at ${tpm}% of your per-minute limit.`,
  ].filter((w): w is string => !!w);

  return (
    <>
      <PageHeader
        title="AI usage"
        description={`Requests and tokens sent to ${status.provider === "gemini" ? "Google Gemini" : "the AI provider"}. Days follow Google's quota day, which resets at midnight Pacific time.`}
      />

      {(warnings.length > 0 || u.rateLimitedToday > 0) && (
        <div role="alert" className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="flex items-center gap-2 font-semibold">
            <AlertIcon /> {warnings.length ? "Close to your free-tier limits" : "Google rate limit reached"}
          </p>
          <ul className="mt-1 list-disc pl-9 text-[13px] leading-6">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
            {u.rateLimitedToday > 0 && (
              <li>
                Google refused {fmt(u.rateLimitedToday)} request{u.rateLimitedToday === 1 ? "" : "s"} today because a rate limit was reached. Users saw
                &quot;AI is busy&quot;.
              </li>
            )}
          </ul>
        </div>
      )}

      {u.thinking14d > 0 && (
        <p className="mb-4 flex items-start gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200">
          <span aria-hidden>💡</span>
          <span>
            Thinking is on: turning it off saves tokens. The model used {fmt(u.thinking14d)} thinking tokens in the last 14 days. Pick a model without
            thinking in <code className="font-mono text-xs">AI_MODEL</code>
            {status.provider === "gemini" && (
              <>
                {" "}
                (for example <code className="font-mono text-xs">gemini-flash-lite-latest</code>)
              </>
            )}
            .
          </span>
        </p>
      )}

      {/* ------------------------- Today / last minute / rate limits ------------------------- */}
      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <section className={`${cardCls} p-5`}>
          <h2 className="font-semibold">Today</h2>
          <p className="mt-3 text-3xl font-semibold tabular-nums">
            {fmt(u.requestsToday)}
            <span className="text-base font-normal text-neutral-500"> / {fmt(settings.freeRpd)} requests</span>
          </p>
          <Meter pct={rpd} label="Requests used today" />
          <p className="mt-2 text-sm">
            Left today: <span className="font-semibold tabular-nums">{fmt(Math.max(0, settings.freeRpd - u.requestsToday))}</span>
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Resets <LocalTime iso={u.resetsAt.toISOString()} relative /> your time.
          </p>
          <p className="mt-3 border-t border-neutral-200 pt-3 text-xs text-neutral-500 dark:border-neutral-800">
            Retries and failed calls count as requests. Your own site limit: {fmt(siteUsed)} / {fmt(settings.siteDailyLimit)} uses (resets at midnight UTC).
          </p>
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="font-semibold">Last minute</h2>
          <div className="mt-3 flex flex-col gap-4">
            <div>
              <p className="flex items-baseline justify-between text-sm">
                <span className="text-neutral-500">Requests</span>
                <span className="tabular-nums">
                  {fmt(u.requestsLastMinute)} / {fmt(settings.freeRpm)}
                </span>
              </p>
              <Meter pct={rpm} label="Requests in the last minute" />
            </div>
            <div>
              <p className="flex items-baseline justify-between text-sm">
                <span className="text-neutral-500">Tokens</span>
                <span className="tabular-nums">
                  {fmt(u.tokensLastMinute)} / {fmt(settings.freeTpm)}
                </span>
              </p>
              <Meter pct={tpm} label="Tokens in the last minute" />
            </div>
          </div>
          <p className="mt-3 text-xs text-neutral-500">Warnings show at {WARN_AT}% of your limits.</p>
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="font-semibold">Google rate limit reached</h2>
          <p className="mt-3 text-3xl font-semibold tabular-nums">
            {fmt(u.rateLimitedToday)}
            <span className="text-base font-normal text-neutral-500"> today</span>
          </p>
          <p className="mt-1 text-sm text-neutral-500">{fmt(u.rateLimited14d)} in the last 14 days (HTTP 429).</p>
          {u.lastFailure && (
            <p className="mt-3 border-t border-neutral-200 pt-3 text-xs leading-5 text-neutral-500 dark:border-neutral-800">
              Last failed call: <LocalTime iso={u.lastFailure.at.toISOString()} mode="datetime" />,{" "}
              {u.lastFailure.code === "quota" || u.lastFailure.code === "rate_limited" ? "rate limit" : u.lastFailure.code === "invalid_key" ? "key rejected" : u.lastFailure.code === "timeout" ? "timeout" : "provider error"}.
              <span className="mt-0.5 line-clamp-2 block break-words font-mono text-[11px]">{u.lastFailure.message}</span>
            </p>
          )}
        </section>
      </div>

      {/* ------------------------- Tokens ------------------------- */}
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <section className={`${cardCls} p-5`}>
          <h2 className="font-semibold">Tokens today</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Input", u.tokensToday.input],
              ["Output", u.tokensToday.output],
              ["Thinking", u.tokensToday.thinking],
              ["Total", u.tokensToday.total],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-neutral-50 px-3 py-2.5 dark:bg-neutral-800/60">
                <dt className="text-xs text-neutral-500">{label}</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums">{fmt(Number(value))}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="font-semibold">Average tokens per request</h2>
          <p className="text-xs text-neutral-500">Last 14 days. A retry counts as its own request.</p>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500">
                <th className="pb-2 font-medium">Kind</th>
                <th className="pb-2 text-right font-medium">Requests</th>
                <th className="pb-2 text-right font-medium">Input</th>
                <th className="pb-2 text-right font-medium">Output</th>
                <th className="pb-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {USAGE_KINDS.map((k) => {
                const a = u.averages[k];
                return (
                  <tr key={k} className="border-t border-neutral-100 dark:border-neutral-800">
                    <td className="py-2">{KIND_LABEL[k]}</td>
                    <td className="py-2 text-right">{a ? fmt(a.calls) : "—"}</td>
                    <td className="py-2 text-right">{a ? fmt(a.input) : "—"}</td>
                    <td className="py-2 text-right">{a ? fmt(a.output) : "—"}</td>
                    <td className="py-2 text-right font-medium">{a ? fmt(a.total) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>

      {/* ------------------------- Last 14 days ------------------------- */}
      <section className={`${cardCls} mb-4 p-5`}>
        <h2 className="font-semibold">Last 14 days</h2>
        <div className="mt-4 grid gap-6 md:grid-cols-2">
          <DayBars title="Requests per day" days={u.days} value={(d) => d.requests} />
          <DayBars title="Tokens per day" days={u.days} value={(d) => d.tokens} />
        </div>
        {u.days.some((d) => d.rateLimited > 0) && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-neutral-500">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" aria-hidden /> Day with Google rate-limit errors (hover a bar for the count)
          </p>
        )}
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">Show as table</summary>
          <table className="mt-2 w-full max-w-lg text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500">
                <th className="pb-1 font-medium">Day</th>
                <th className="pb-1 text-right font-medium">Requests</th>
                <th className="pb-1 text-right font-medium">Tokens</th>
                <th className="pb-1 text-right font-medium">Rate limited</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[...u.days].reverse().map((d) => (
                <tr key={d.day} className="border-t border-neutral-100 dark:border-neutral-800">
                  <td className="py-1">{dayLabel(d.day)}</td>
                  <td className="py-1 text-right">{fmt(d.requests)}</td>
                  <td className="py-1 text-right">{fmt(d.tokens)}</td>
                  <td className="py-1 text-right">{fmt(d.rateLimited)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      {/* ------------------------- Recent requests ------------------------- */}
      <section className={`${cardCls} mb-4 overflow-hidden`}>
        <div className="px-5 pb-2 pt-5">
          <h2 className="font-semibold">Recent requests</h2>
          <p className="text-xs text-neutral-500">The 20 newest AI answers. Calls = 2 when the answer was retried.</p>
        </div>
        {u.recent.length === 0 ? (
          <p className="px-5 pb-6 pt-2 text-sm text-neutral-500">No AI requests yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-xs text-neutral-500 dark:border-neutral-800">
                  <th className="px-5 py-2 font-medium">Time</th>
                  <th className="px-3 py-2 font-medium">Kind</th>
                  <th className="px-3 py-2 font-medium">Model</th>
                  <th className="px-3 py-2 text-right font-medium">Tokens (in / out / think)</th>
                  <th className="px-3 py-2 text-right font-medium">Calls</th>
                  <th className="px-3 py-2 text-right font-medium">Duration</th>
                  <th className="px-5 py-2 font-medium">User</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {u.recent.map((r) => (
                  <tr key={r.id} className="border-b border-neutral-100 last:border-0 dark:border-neutral-800">
                    <td className="whitespace-nowrap px-5 py-2">
                      <a href={`/admin/ai/logs/${r.id}`} className="hover:underline">
                        <LocalTime iso={r.createdAt.toISOString()} mode="datetime" />
                      </a>
                    </td>
                    <td className="px-3 py-2">{KIND_LABEL[r.kind] ?? r.kind}</td>
                    <td className="max-w-[180px] truncate px-3 py-2 font-mono text-xs">{r.model ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {r.totalTokens === null ? (
                        <span className="text-neutral-400">not tracked</span>
                      ) : (
                        <>
                          <span className="font-medium">{fmt(r.totalTokens)}</span>
                          <span className="text-xs text-neutral-500">
                            {" "}
                            ({fmt(r.inputTokens ?? 0)} / {fmt(r.outputTokens ?? 0)} / {fmt(r.thinkingTokens ?? 0)})
                          </span>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">{r.apiCalls ?? 1}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">{r.durationMs === null ? "—" : `${(r.durationMs / 1000).toFixed(1)} s`}</td>
                    <td className="max-w-[220px] truncate px-5 py-2 text-neutral-600 dark:text-neutral-400">{r.email ?? "Deleted user"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ------------------------- Free-tier limits ------------------------- */}
      <section className={`${cardCls} max-w-3xl p-5`}>
        <h2 className="font-semibold">Your free-tier limits</h2>
        <p className="mb-4 mt-1 text-xs text-neutral-500">
          Copy them from the rate limits page in Google AI Studio for your model. They are only used for the numbers and warnings on this page; they
          don&apos;t block requests (the daily use limits in AI settings do).
        </p>
        <QuotaForm values={{ freeRpm: settings.freeRpm, freeRpd: settings.freeRpd, freeTpm: settings.freeTpm }} />
      </section>
    </>
  );
}

/* ------------------------------------------------------------------ */

function Meter({ pct, label }: { pct: number; label: string }) {
  const width = Math.min(100, pct);
  return (
    <div
      className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"
      role="progressbar"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full ${pct >= 100 ? "bg-red-500" : pct >= WARN_AT ? "bg-amber-500" : "bg-emerald-500"}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

function dayLabel(day: string) {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** One single-series bar chart (plain HTML/CSS): one bar per day, hover for the exact value. */
function DayBars({ title, days, value }: { title: string; days: UsageDay[]; value: (d: UsageDay) => number }) {
  const max = Math.max(1, ...days.map(value));
  const total = days.reduce((s, d) => s + value(d), 0);
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{title}</span>
        <span className="text-xs tabular-nums text-neutral-500">
          {fmt(total)} total · max {fmt(max === 1 && total === 0 ? 0 : max)}
        </span>
      </figcaption>
      <div className="relative mt-3 h-40 border-b border-neutral-200 dark:border-neutral-700">
        {/* recessive gridline at half the max */}
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-neutral-100 dark:border-neutral-800" aria-hidden />
        <div className="absolute inset-0 flex items-end gap-[2px]">
          {days.map((d, i) => {
            const v = value(d);
            const h = v ? Math.max(2, (v / max) * 100) : 0;
            return (
              <div key={d.day} className="group relative flex h-full flex-1 items-end justify-center" aria-label={`${dayLabel(d.day)}: ${fmt(v)}`}>
                <div className="w-full max-w-7 rounded-t-[4px] bg-emerald-500 transition group-hover:bg-emerald-600 dark:bg-emerald-400" style={{ height: `${h}%` }} />
                <div
                  role="tooltip"
                  className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block dark:bg-neutral-100 dark:text-neutral-900 ${
                    i < 3 ? "left-0" : i > days.length - 4 ? "right-0" : "left-1/2 -translate-x-1/2"
                  }`}
                >
                  <span className="font-medium">{dayLabel(d.day)}</span>: {fmt(v)}
                  {d.rateLimited > 0 && <span className="block text-red-300 dark:text-red-700">⚠ {fmt(d.rateLimited)} rate-limited</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-1 flex gap-[2px] text-[10px] text-neutral-500">
        {days.map((d, i) => (
          <div key={d.day} className="flex flex-1 flex-col items-center">
            {d.rateLimited > 0 ? <span className="mb-0.5 h-1.5 w-1.5 rounded-full bg-red-500" aria-label="Rate limited" /> : <span className="mb-0.5 h-1.5" />}
            {i % 2 === (days.length - 1) % 2 ? <span className="tabular-nums">{Number(d.day.slice(8))}</span> : null}
          </div>
        ))}
      </div>
    </figure>
  );
}

const AlertIcon = () => (
  <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
    <path d="M12 9v4M12 17h.01" />
  </svg>
);
