import Link from "next/link";
import type { User } from "@/lib/auth";

export function Avatar({ user, size = 32 }: { user: Pick<User, "name" | "email" | "avatarUrl">; size?: number }) {
  const letter = (user.name || user.email)[0]?.toUpperCase() ?? "?";
  if (user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote Google avatar, no need for image optimization
      <img
        src={user.avatarUrl}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-emerald-100 font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {letter}
    </span>
  );
}

/** Header link: "Sign in" when signed out, the user's avatar (to their account page) when signed in. */
export default function UserMenu({ user }: { user: User | null }) {
  if (!user) {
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
      {user.role === "admin" && (
        <Link href="/admin" className="text-sm text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white">
          Admin
        </Link>
      )}
      <Link href="/account" title={`${user.email} (your account)`} aria-label="Your account" className="rounded-full ring-emerald-500/40 hover:ring-2">
        <Avatar user={user} size={30} />
      </Link>
    </div>
  );
}
