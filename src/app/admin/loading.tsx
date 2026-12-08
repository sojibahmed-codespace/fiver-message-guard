import { AdminContentSkeleton, Bone } from "@/components/Skeleton";

/** Shown while the admin panel opens (before its layout has checked the user). */
export default function AdminLoading() {
  return (
    <div className="min-h-screen">
      <div className="border-b border-neutral-200 bg-white/85 dark:border-neutral-800 dark:bg-neutral-950/85">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <Bone className="h-8 w-8" />
            <Bone className="h-4 w-16" />
          </div>
          <Bone className="h-8 w-40" />
        </div>
      </div>
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-8">
        <div className="hidden flex-col gap-2 lg:flex">
          {Array.from({ length: 8 }, (_, i) => (
            <Bone key={i} className="h-8 w-full" />
          ))}
        </div>
        <AdminContentSkeleton />
      </div>
    </div>
  );
}
