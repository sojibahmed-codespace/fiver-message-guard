import Image from "next/image";
import Link from "next/link";
import SiteNav from "./SiteNav";
import UserMenu from "./UserMenu";

/**
 * Static (no database, no cookies), so the pages using it can be cached. The nav's active link and the user menu run in the browser.
 * `brand`: white text for the green band at the top of the home page (the page draws the band behind it).
 */
export default function SiteHeader({ siteName = "Fiverr Message Guard", brand = false }: { siteName?: string; brand?: boolean }) {
  return (
    <header
      className={
        brand
          ? "relative z-30"
          : "sticky top-0 z-30 border-b border-neutral-200/70 bg-white/90 backdrop-blur dark:border-white/10 dark:bg-neutral-950/85"
      }
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 sm:h-[68px] sm:px-6">
        <Link href="/" aria-label={`${siteName} home`} className="flex shrink-0 items-center gap-2.5">
          <Image
            src="/logo.png"
            alt=""
            width={30}
            height={30}
            unoptimized
            priority
            className={`h-[30px] w-[30px] rounded-lg object-contain ${brand ? "bg-white p-0.5" : ""}`}
          />
          <span className={`text-base font-bold tracking-tight ${brand ? "text-white" : "text-neutral-900 dark:text-white"}`}>
            {siteName}
          </span>
        </Link>
        <SiteNav variant="desktop" brand={brand} />
        <div className="ml-auto">
          <UserMenu brand={brand} />
        </div>
      </div>
      {/* Small screens: the links get their own row, scrollable if they don't fit. */}
      <SiteNav variant="mobile" brand={brand} />
    </header>
  );
}
