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
  const { settings, templates, categories } = await getPublicData();
  return (
    <>
      <SiteHeader siteName={settings.siteName} />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Message templates</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-neutral-600 dark:text-neutral-400">{settings.templatesIntro}</p>
        </div>
        <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          <TemplatesPageClient templates={templates} categories={categories} />
        </div>
      </main>
    </>
  );
}
