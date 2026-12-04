import MessageChecker from "@/components/MessageChecker";
import SiteHeader from "@/components/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="mb-6 sm:mb-8">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Check your message before you send it</h1>
          <p className="mt-2 max-w-2xl text-[15px] text-neutral-600 dark:text-neutral-400">
            Problem words are highlighted right in your text, with a safer way to say it. Nothing leaves your browser.
          </p>
        </div>
        <MessageChecker />
        <p className="mt-10 text-xs text-neutral-500">
          Not affiliated with Fiverr. This is a helper tool and can&apos;t guarantee how Fiverr reviews a message. See Fiverr&apos;s{" "}
          <a className="underline underline-offset-2" href="https://www.fiverr.com/legal-portal/legal-terms/terms-of-service" target="_blank" rel="noreferrer">
            Terms of Service
          </a>{" "}
          and{" "}
          <a className="underline underline-offset-2" href="https://www.fiverr.com/legal-portal/legal-terms/community-standards" target="_blank" rel="noreferrer">
            Community Standards
          </a>
          .
        </p>
      </main>
    </>
  );
}
