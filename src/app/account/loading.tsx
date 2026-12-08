import SiteHeader from "@/components/SiteHeader";
import { AccountBand, CardSkeleton } from "./ui";

/** Shown at once while the account page loads: the same green band and cards, so nothing jumps. */
export default function Loading() {
  return (
    <div className="min-h-screen" aria-busy="true">
      <span className="sr-only">Loading…</span>
      <AccountBand header={<SiteHeader brand />}>
        <div className="flex items-center gap-5">
          <div className="h-[72px] w-[72px] animate-pulse rounded-full bg-white/15" />
          <div className="flex-1">
            <div className="h-3.5 w-24 animate-pulse rounded bg-white/15" />
            <div className="mt-3 h-8 w-56 max-w-full animate-pulse rounded-lg bg-white/20" />
            <div className="mt-3 h-4 w-44 animate-pulse rounded bg-white/15" />
          </div>
        </div>
      </AccountBand>
      <main className="mx-auto -mt-16 max-w-7xl px-4 pb-16 sm:-mt-20 sm:px-6">
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
          <div className="flex flex-col gap-5 lg:gap-6">
            <CardSkeleton tall />
            <CardSkeleton />
          </div>
          <div className="flex flex-col gap-5 lg:gap-6">
            <CardSkeleton short />
            <CardSkeleton short />
          </div>
        </div>
      </main>
    </div>
  );
}
