import ReplyAssistant from "@/components/ReplyAssistant";
import SiteHeader from "@/components/SiteHeader";
import { getAiEnv, getAiSettings } from "@/lib/ai/config";
import { getRemainingUses } from "@/lib/ai/limits";
import { getCurrentUser } from "@/lib/auth";
import { getPolicyConfig, getSettings } from "@/lib/data";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Reply assistant · Fiverr Message Guard",
  description: "Paste a buyer's message and get a professional, Fiverr-policy-safe reply.",
};

export default async function ReplyPage() {
  const [settings, policy, user, aiSettings] = await Promise.all([
    getSettings(),
    getPolicyConfig(),
    getCurrentUser(),
    getAiSettings(),
  ]);
  const aiAvailable = !!getAiEnv() && aiSettings.enabled;
  const remaining = user && aiAvailable ? await getRemainingUses(user, aiSettings) : null;

  return (
    <>
      <SiteHeader siteName={settings.siteName} />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Reply assistant</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-neutral-600 dark:text-neutral-400">
            Paste a buyer&apos;s message, choose what you want to say, and get a professional reply that follows
            Fiverr&apos;s rules. Always read it before you send it.
          </p>
        </div>
        <ReplyAssistant aiAvailable={aiAvailable} signedIn={!!user} initialRemaining={remaining} policyConfig={policy} />
      </main>
    </>
  );
}
