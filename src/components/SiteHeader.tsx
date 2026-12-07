import Image from "next/image";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import UserMenu from "./UserMenu";

const LINKS = [
  { href: "/", label: "Checker" },
  { href: "/templates", label: "Templates" },
  { href: "/reply", label: "Reply assistant" },
  { href: "/policy", label: "Policy rules" },
];

function NavLinks() {
  return LINKS.map((l) => (
    <Link key={l.href} href={l.href} className="shrink-0 whitespace-nowrap hover:text-neutral-900 dark:hover:text-white">
      {l.label}
    </Link>
  ));
}

export default async function SiteHeader({ siteName = "Fiverr Message Guard" }: { siteName?: string }) {
  const user = await getCurrentUser();
  return (
    <header className="border-b border-black/10 bg-white/80 backdrop-blur dark:border-white/10 dark:bg-neutral-950/80">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" aria-label={`${siteName} home`} className="flex shrink-0 items-center gap-2 font-semibold">
          <Image
            src="/Fiverr%20Message%20Guard.png"
            alt=""
            width={32}
            height={32}
            priority
            className="h-8 w-8 rounded-lg object-contain"
          />
          <span className="sm:hidden md:inline">{siteName}</span>
        </Link>
        <div className="flex items-center gap-4 sm:gap-6">
          <nav aria-label="Main" className="hidden gap-4 text-sm text-neutral-600 sm:flex dark:text-neutral-400">
            <NavLinks />
          </nav>
          <UserMenu user={user} />
        </div>
      </div>
      {/* Phones: the links get their own row, scrollable if they don't fit. */}
      <nav
        aria-label="Main"
        className="flex gap-5 overflow-x-auto border-t border-black/5 px-4 py-2.5 text-sm text-neutral-600 sm:hidden dark:border-white/5 dark:text-neutral-400"
      >
        <NavLinks />
      </nav>
    </header>
  );
}
