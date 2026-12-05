import Image from "next/image";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import UserMenu from "./UserMenu";

export default async function SiteHeader({ siteName = "Fiverr Message Guard" }: { siteName?: string }) {
  const user = await getCurrentUser();
  return (
    <header className="border-b border-black/10 bg-white/80 backdrop-blur dark:border-white/10 dark:bg-neutral-950/80">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" aria-label={`${siteName} home`} className="flex items-center gap-2 font-semibold">
          <Image
            src="/Fiverr%20Message%20Guard.png"
            alt=""
            width={32}
            height={32}
            priority
            className="h-8 w-8 rounded-lg object-contain"
          />
          <span className="hidden sm:inline">{siteName}</span>
        </Link>
        <div className="flex items-center gap-4 sm:gap-6">
          <nav className="flex gap-4 text-sm text-neutral-600 dark:text-neutral-400">
            <Link href="/" className="hover:text-neutral-900 dark:hover:text-white">Checker</Link>
            <Link href="/templates" className="hover:text-neutral-900 dark:hover:text-white">Templates</Link>
            <Link href="/policy" className="hover:text-neutral-900 dark:hover:text-white">Policy rules</Link>
          </nav>
          <UserMenu user={user} />
        </div>
      </div>
    </header>
  );
}
