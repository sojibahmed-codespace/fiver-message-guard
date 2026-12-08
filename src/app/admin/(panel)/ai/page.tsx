import { PageHeader, cardCls } from "@/components/admin/styles";
import { DEFAULT_STYLE_GUIDE, getAiSettings, getAiStatus, isOldDefaultStyleGuide, userKeysSecretStatus } from "@/lib/ai/config";
import { countUsersWithKeys } from "@/lib/ai/keys";
import { getSiteUsageToday } from "@/lib/ai/admin";
import AiSettingsForm from "./AiSettingsForm";
import StyleGuideUpdate from "./StyleGuideUpdate";
import TestConnection from "./TestConnection";

export const dynamic = "force-dynamic";

export default async function AiSettingsAdmin() {
  const [settings, used, usersWithKeys] = await Promise.all([getAiSettings(), getSiteUsageToday(), countUsersWithKeys()]);
  const status = getAiStatus();
  const pct = Math.min(100, Math.round((used / Math.max(1, settings.siteDailyLimit)) * 100));
  const live = status.ready && settings.enabled;

  return (
    <>
      <PageHeader title="AI settings" description="Turn AI on or off, set the daily limits and teach it your writing style." />

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <section className={`${cardCls} p-5`}>
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-semibold">Status</h2>
            <span
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                live
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                  : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
              }`}
            >
              {live ? "AI is live" : !status.ready ? "Not set up" : "Turned off"}
            </span>
          </div>
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-neutral-500">API key</dt>
            <dd>
              {status.keySet ? (
                <span className="text-emerald-700 dark:text-emerald-400">✓ Configured</span>
              ) : (
                <span className="text-amber-700 dark:text-amber-400">Not set</span>
              )}
            </dd>
            <dt className="text-neutral-500">Provider</dt>
            <dd className="truncate">{status.provider}</dd>
            <dt className="text-neutral-500">Model</dt>
            <dd className="truncate font-mono text-xs leading-5">{status.model || "—"}</dd>
          </dl>
          {!status.ready && (
            <p className="mt-3 text-xs text-neutral-500">
              {status.keySet
                ? "The AI env vars are incomplete. Check AI_PROVIDER, AI_MODEL and AI_BASE_URL."
                : "Add AI_API_KEY to your env vars (.env.local or your hosting settings) and restart. The key is never shown here."}
            </p>
          )}
          <div className="mt-4 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <TestConnection disabled={!status.ready} />
          </div>
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="font-semibold">Today&apos;s usage</h2>
          <p className="mt-3 text-3xl font-semibold tabular-nums">
            {used.toLocaleString("en-US")}
            <span className="text-base font-normal text-neutral-500"> / {settings.siteDailyLimit.toLocaleString("en-US")}</span>
          </p>
          <p className="mt-1 text-xs text-neutral-500">AI requests for the whole site today (resets at midnight UTC).</p>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800"
            role="progressbar"
            aria-label="Site-wide AI requests used today"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className={`h-full rounded-full ${pct >= 90 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
          </div>
        </section>
      </div>

      <StyleGuideUpdate outdated={isOldDefaultStyleGuide(settings.styleGuide)} newDefault={DEFAULT_STYLE_GUIDE} />
      {/* Keyed on the style guide so the textarea shows the new text after an update. */}
      <AiSettingsForm key={settings.styleGuide} settings={settings} keysSecret={userKeysSecretStatus()} usersWithKeys={usersWithKeys} />
    </>
  );
}
