/**
 * Grey placeholder blocks for loading screens (server-safe, no JavaScript).
 * `data-route-loading` marks a loading screen; the top progress bar waits until it is gone.
 */
export function Bone({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-lg bg-neutral-200/80 dark:bg-neutral-800 ${className}`} />;
}

/** The page body while a route loads: title, intro line and a card. */
export function PageSkeleton({ wide = true }: { wide?: boolean }) {
  return (
    <main
      className={`mx-auto px-4 pb-16 pt-8 sm:px-6 sm:pt-10 ${wide ? "max-w-7xl" : "max-w-3xl"}`}
      aria-busy="true"
      aria-live="polite"
      data-route-loading
    >
      <span className="sr-only">Loading…</span>
      <Bone className="h-8 w-2/3 max-w-md" />
      <Bone className="mt-3 h-4 w-full max-w-xl" />
      <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          <Bone className="h-4 w-40" />
          <Bone className="mt-5 h-48 w-full" />
          <div className="mt-4 flex gap-2">
            <Bone className="h-9 w-28" />
            <Bone className="h-9 w-24" />
          </div>
        </div>
        <div className="hidden flex-col gap-3 lg:flex">
          <Bone className="h-28 w-full rounded-2xl" />
          <Bone className="h-16 w-full rounded-2xl" />
          <Bone className="h-16 w-full rounded-2xl" />
        </div>
      </div>
    </main>
  );
}

/** The admin content area while an admin page loads. */
export function AdminContentSkeleton() {
  return (
    <div aria-busy="true" aria-live="polite" data-route-loading>
      <span className="sr-only">Loading…</span>
      <Bone className="h-7 w-56" />
      <Bone className="mt-2 h-4 w-80 max-w-full" />
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Bone className="h-24 rounded-2xl" />
        <Bone className="h-24 rounded-2xl" />
        <Bone className="h-24 rounded-2xl" />
      </div>
      <div className="mt-6 flex flex-col gap-2 rounded-2xl border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
        {Array.from({ length: 6 }, (_, i) => (
          <Bone key={i} className="h-10 w-full" />
        ))}
      </div>
    </div>
  );
}
