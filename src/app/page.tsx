import MessageChecker from "@/components/MessageChecker";
import SiteHeader from "@/components/SiteHeader";
import { isAiAvailable } from "@/lib/ai/config";
import { getPublicData } from "@/lib/data";

/** Static page (ISR): the data is cached and admin edits revalidate it; this is only a safety net. */
export const revalidate = 3600;

export default async function Home() {
  const [{ settings, policy, dictionary, templates, categories }, aiAvailable] =
    await Promise.all([getPublicData(), isAiAvailable()]);
  return (
    <div className="min-h-screen">
      {/* Green band behind the header and title; the checker cards overlap its bottom edge. */}
      <div className="bg-[radial-gradient(80%_120%_at_80%_0%,#0f766e_0%,#064e3b_60%)] pb-24 sm:pb-32">
        <SiteHeader siteName={settings.siteName} brand />
        <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-10">
          <h1 className="animate-fade-up text-[28px] font-bold leading-tight tracking-tight text-white sm:text-[40px]">{settings.heroTitle}</h1>
          <p className="mt-2 max-w-2xl animate-fade-up text-[15px] leading-6 text-emerald-100/85 sm:text-base" style={{ animationDelay: "80ms" }}>{settings.heroSubtitle}</p>
        </section>
      </div>
      <main className="mx-auto -mt-16 max-w-7xl px-4 pb-16 sm:-mt-24 sm:px-6">
        <MessageChecker
          templates={templates}
          categories={categories}
          policyConfig={policy}
          siteDictionary={dictionary}
          aiAvailable={aiAvailable}
        />
        {/* <p className="mt-16 text-xs text-neutral-400">
          Not affiliated with Fiverr. This is a helper tool and can&apos;t
          guarantee how Fiverr reviews a message. See Fiverr&apos;s{" "}
          <a
            className="underline underline-offset-2"
            href="https://www.fiverr.com/legal-portal/legal-terms/terms-of-service"
            target="_blank"
            rel="noreferrer"
          >
            Terms of Service
          </a>{" "}
          and{" "}
          <a
            className="underline underline-offset-2"
            href="https://www.fiverr.com/legal-portal/legal-terms/community-standards"
            target="_blank"
            rel="noreferrer"
          >
            Community Standards
          </a>
          .
        </p> */}
      </main>
    </div>
  );
}
