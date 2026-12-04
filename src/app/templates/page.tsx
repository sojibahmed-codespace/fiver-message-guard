import SiteHeader from "@/components/SiteHeader";
import TemplatesPageClient from "./TemplatesPageClient";


export const metadata = {
  title: "Message templates · Fiverr Message Guard",
  description: "Professional, Fiverr-policy-safe message templates for every stage of an order.",
};

export default function TemplatesPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Message templates</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-neutral-600 dark:text-neutral-400">
            Professional messages for every stage of an order. Each one follows Fiverr&apos;s rules. Fill in the blanks,
            then copy it or open it in the checker.
          </p>
        </div>
        <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          <TemplatesPageClient />
        </div>
      </main>
    </>
  );
}
