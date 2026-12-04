import MessageChecker from "@/components/MessageChecker";
import SiteHeader from "@/components/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-8 max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Check your Fiverr message before you send it</h1>
          <p className="mt-3 text-neutral-600 dark:text-neutral-400">
            Detects off-platform payments, contact sharing, review manipulation, prohibited services, abusive language and
            words Fiverr&apos;s inbox filter commonly flags. Everything runs in your browser.
          </p>
        </div>
        <MessageChecker />
        <p className="mt-10 text-xs text-neutral-500">
          Heuristic checker, not affiliated with Fiverr. It cannot guarantee how Fiverr will treat a message. Always follow the
          official{" "}
          <a className="underline" href="https://www.fiverr.com/legal-portal/legal-terms/terms-of-service" target="_blank" rel="noreferrer">
            Terms of Service
          </a>{" "}
          and{" "}
          <a className="underline" href="https://www.fiverr.com/legal-portal/legal-terms/community-standards" target="_blank" rel="noreferrer">
            Community Standards
          </a>
          .
        </p>
      </main>
    </>
  );
}
