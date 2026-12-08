import Image from "next/image";
import Link from "next/link";
import AdminNav from "@/components/admin/AdminNav";
import { buttonCls } from "@/components/admin/styles";
import { requireAdmin } from "@/lib/auth";
import { Avatar } from "@/components/Avatar";
import { logout } from "../../auth/actions";

export const metadata = { title: "Admin", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/85 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/85">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2 font-semibold">
            <Image src="/logo.png" alt="" width={32} height={32} unoptimized priority className="h-8 w-8 rounded-lg" />
            <span>Admin</span>
          </Link>
          <div className="flex items-center gap-2 text-sm">
            <Link href="/" target="_blank" className={buttonCls("ghost")}>
              View site ↗
            </Link>
            <Link href="/account" title="Your account" className="hidden items-center gap-2 text-neutral-500 hover:text-neutral-800 sm:flex dark:hover:text-neutral-200">
              <Avatar user={admin} size={26} />
              {admin.email}
            </Link>
            <form action={logout}>
              <button className={buttonCls("secondary")}>Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:py-8">
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <AdminNav />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
