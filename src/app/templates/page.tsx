import SiteHeader from "@/components/SiteHeader";
import { getPublicData } from "@/lib/data";
import TemplatesPageClient from "./TemplatesPageClient";

/** Static page (ISR): the data is cached and admin edits revalidate it; this is only a safety net. */
export const revalidate = 3600;

export const metadata = {
  title: "Message templates · Fiverr Message Guard",
  description: "Professional, Fiverr-policy-safe message templates for every stage of an order.",
};

export default async function TemplatesPage() {
  const { settings, templates, categories, policy } = await getPublicData();
  return (
    <div className="min-h-screen">
      {/* Green band behind the header and title; the search box and cards overlap its bottom edge. */}
      <div className="bg-[radial-gradient(80%_120%_at_80%_0%,#0f766e_0%,#064e3b_60%)] pb-38 sm:pb-36">
        <SiteHeader siteName={settings.siteName} brand />
        <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-10">
          <h1 className="animate-fade-up text-[28px] font-bold leading-tight tracking-tight text-white sm:text-[40px]">Message templates</h1>
          <p className="mt-2 max-w-2xl animate-fade-up text-[15px] leading-6 text-emerald-100/85 sm:text-base" style={{ animationDelay: "80ms" }}>{settings.templatesIntro}</p>
 
        </section>
      </div>
      <main className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <TemplatesPageClient templates={templates} categories={categories} policyConfig={policy} />
      </main>
    </div>
  );
}
