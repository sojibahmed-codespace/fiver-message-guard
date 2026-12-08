"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/hooks/useMe";

/** Main navigation: plain text links. Admin shows for admins only. `brand` is the white-on-green look of the home page. */

const LINKS = [
  { href: "/", label: "Checker" },
  { href: "/reply", label: "Reply" },
  { href: "/templates", label: "Templates" },
  { href: "/policy", label: "Policy" },
];
const ADMIN = { href: "/admin", label: "Admin" };

export default function SiteNav({ variant, brand = false }: { variant: "desktop" | "mobile"; brand?: boolean }) {
  const pathname = usePathname();
  const me = useMe();
  const links = me?.role === "admin" ? [...LINKS, ADMIN] : LINKS;
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

  const on = brand ? "font-semibold text-white" : "font-semibold text-neutral-900 dark:text-white";
  const off = brand
    ? "text-emerald-100/75 hover:text-white"
    : "text-neutral-500 hover:text-neutral-900 dark:hover:text-white";

  return (
    <nav
      aria-label="Main"
      className={
        variant === "desktop"
          ? "hidden items-center gap-7 text-[15px] md:flex"
          : "flex gap-6 overflow-x-auto px-4 pb-3 text-sm [scrollbar-width:none] sm:px-6 md:hidden"
      }
    >
      {links.map((l) => {
        const active = isActive(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 transition ${active ? on : off}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
