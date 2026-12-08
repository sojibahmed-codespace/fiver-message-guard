"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMe } from "@/hooks/useMe";
import { logout } from "@/app/auth/actions";
import { Avatar } from "./Avatar";

/**
 * Header: "Sign in" when signed out; when signed in, the avatar with a small menu
 * (account, admin panel for admins, sign out).
 * Loaded in the browser (GET /api/me), so the pages around it can be static.
 */
export default function UserMenu({ brand = false }: { brand?: boolean }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (me === undefined) {
    // Neutral placeholder, about the size of the avatar, while we don't know yet.
    return <span aria-hidden="true" className={`block h-9 w-9 animate-pulse rounded-full ${brand ? "bg-white/20" : "bg-neutral-100 dark:bg-neutral-800"}`} />;
  }
  if (!me) {
    return (
      <Link
        href="/login"
        className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition ${brand ? "bg-white text-emerald-900 hover:bg-emerald-50" : "bg-emerald-600 text-white hover:bg-emerald-700"}`}
      >
        Sign in
      </Link>
    );
  }

  const item =
    "flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className={`flex items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 ${brand ? "ring-2 ring-white/60 focus-visible:ring-white" : "ring-emerald-500/40"}`}
      >
        <Avatar user={me} size={36} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-2 w-60 rounded-xl border border-neutral-200 bg-white p-1 shadow-lg dark:border-neutral-800 dark:bg-neutral-900"
        >
          <div className="px-3 pb-2 pt-1.5">
            <p className="truncate text-sm font-semibold">{me.name || "Your account"}</p>
            <p className="truncate text-xs text-neutral-500">{me.email}</p>
          </div>
          <div className="my-1 h-px bg-neutral-100 dark:bg-neutral-800" />
          <Link role="menuitem" href="/account" className={item} onClick={() => setOpen(false)}>
            Your account
          </Link>
          {me.role === "admin" && (
            <Link role="menuitem" href="/admin" className={item} onClick={() => setOpen(false)}>
              Admin panel
            </Link>
          )}
          <form action={logout}>
            <button role="menuitem" type="submit" className={`${item} text-red-600 dark:text-red-400`}>
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
