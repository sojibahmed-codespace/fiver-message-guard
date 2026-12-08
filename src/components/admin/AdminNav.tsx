"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavLink = { href: string; label: string; icon: string; /** Only this exact path, not the pages under it. */ exact?: boolean };

const GROUPS: { title?: string; links: NavLink[] }[] = [
  {
    links: [
      { href: "/admin", label: "Dashboard", icon: "M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10", exact: true },
      { href: "/admin/templates", label: "Templates", icon: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h5" },
      { href: "/admin/categories", label: "Categories", icon: "M3 7h7l2 2h9v10H3z" },
      { href: "/admin/rules", label: "Policy rules", icon: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" },
      { href: "/admin/dictionary", label: "Dictionary", icon: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" },
      { href: "/admin/settings", label: "Site settings", icon: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" },
      { href: "/admin/users", label: "Users", icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" },
    ],
  },
  {
    title: "AI",
    links: [
      { href: "/admin/ai", label: "AI settings", icon: "M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 3v4M17 5h4", exact: true },
      { href: "/admin/ai/usage", label: "AI usage", icon: "M3 3v18h18M8 17V11M13 17V7M18 17v-4" },
      { href: "/admin/ai/logs", label: "AI log", icon: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" },
      { href: "/admin/ai/examples", label: "Examples", icon: "M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" },
    ],
  },
];

export default function AdminNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col">
      {GROUPS.map((g, gi) => (
        <div key={gi} className="flex shrink-0 items-center gap-1 lg:flex-col lg:items-stretch">
          {g.title && (
            <p className="ml-2 shrink-0 border-l border-neutral-200 pl-3 text-xs font-semibold uppercase tracking-wide text-neutral-400 lg:mb-1 lg:ml-0 lg:mt-5 lg:border-0 lg:px-3 dark:border-neutral-800">
              {g.title}
            </p>
          )}
          {g.links.map((l) => {
            const active = l.exact ? path === l.href : path === l.href || path.startsWith(`${l.href}/`);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition ${
                  active
                    ? "bg-neutral-900 font-medium text-white dark:bg-white dark:text-neutral-900"
                    : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white"
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={l.icon} />
                </svg>
                {l.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
