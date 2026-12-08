import SiteHeader from "@/components/SiteHeader";
import { PageSkeleton } from "@/components/Skeleton";

/** Shown at once while a site page loads (account, reply assistant, sign-in…), so clicks feel instant. */
export default function Loading() {
  return (
    <>
      <SiteHeader />
      <PageSkeleton />
    </>
  );
}
