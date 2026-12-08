import { AdminContentSkeleton } from "@/components/Skeleton";

/** Between admin pages: the header and menu stay, only the content area shows a placeholder. */
export default function AdminPanelLoading() {
  return <AdminContentSkeleton />;
}
