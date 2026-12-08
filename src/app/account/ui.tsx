/** Account page pieces shared by the page and its loading screen (server-safe, no hooks). */

export const ACCOUNT_CARD =
  "rounded-[20px] bg-white shadow-[0_10px_40px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.04] dark:bg-neutral-900 dark:ring-white/10";

export function AccountBand({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="bg-[radial-gradient(80%_120%_at_80%_0%,#0f766e_0%,#064e3b_60%)] pb-24 sm:pb-28">
      {header}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-10">{children}</section>
    </div>
  );
}

const Bone = ({ className = "" }: { className?: string }) => (
  <div aria-hidden className={`animate-pulse rounded-lg bg-neutral-200/70 dark:bg-neutral-800 ${className}`} />
);

export function CardSkeleton({ tall, short }: { tall?: boolean; short?: boolean }) {
  return (
    <div className={`${ACCOUNT_CARD} p-5 sm:p-6`} aria-busy="true">
      <Bone className="h-5 w-40" />
      <Bone className="mt-2.5 h-3.5 w-3/4" />
      {!short && <Bone className={`mt-6 w-full ${tall ? "h-28" : "h-20"}`} />}
      {!short && <Bone className="mt-4 h-10 w-32 rounded-xl" />}
    </div>
  );
}
