import Link from "next/link";

export default function SiteHeader() {
  return (
    <header className="border-b border-black/10 bg-white/80 backdrop-blur dark:border-white/10 dark:bg-neutral-950/80">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-600 text-sm font-bold text-white">✓</span>
          <span className="hidden sm:inline">Fiverr Message Guard</span>
          <span className="sm:hidden">Message Guard</span>
        </Link>
        <nav className="flex gap-4 text-sm text-neutral-600 dark:text-neutral-400">
          <Link href="/" className="hover:text-neutral-900 dark:hover:text-white">Checker</Link>
          <Link href="/policy" className="hover:text-neutral-900 dark:hover:text-white">Policy rules</Link>
        </nav>
      </div>
    </header>
  );
}
