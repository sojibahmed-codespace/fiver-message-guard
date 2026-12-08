"use client";

import Link from "next/link";
import { useMe } from "@/hooks/useMe";
import { Avatar } from "./Avatar";

/**
 * Header link: "Sign in" when signed out, the user's avatar (to their account page) when signed in.
 * Loaded in the browser (GET /api/me), so the pages around it can be static.
 */
export default function UserMenu() {
  const me = useMe();

  if (me === undefined) {
    // Neutral placeholder, about the size of the avatar, while we don't know yet.
    return <span aria-hidden="true" className="block h-[30px] w-[30px] animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-800" />;
  }
  if (!me) {
    return (
      <Link
        href="/login"
        className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
      >
        Sign in
      </Link>
    );
  }
  return (
    <div className="flex items-center gap-3">
      {me.role === "admin" && (
        <Link href="/admin" className="text-sm text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white">
          Admin
        </Link>
      )}
      <Link href="/account" title={`${me.email} (your account)`} aria-label="Your account" className="rounded-full ring-emerald-500/40 hover:ring-2">
        <Avatar user={me} size={30} />
      </Link>
    </div>
  );
}
