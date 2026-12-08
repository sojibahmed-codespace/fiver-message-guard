import { Suspense } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { Avatar } from "@/components/Avatar";
import { hasPassword, requireUser, type User } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { getAiUserStatus } from "@/lib/ai/access";
import { getAiSettings, isAiAvailable, userKeysEnabled } from "@/lib/ai/config";
import { getMaskedUserKey, getUserKeyUsage } from "@/lib/ai/keys";
import { logout } from "../auth/actions";
import AiKeyCard from "./AiKeyCard";
import PasswordForm from "./PasswordForm";
import { ACCOUNT_CARD, AccountBand, CardSkeleton } from "./ui";

export const dynamic = "force-dynamic";

export const metadata = { title: "Your account", robots: { index: false } };

/**
 * Streams: the band (name, email, role) shows as soon as the user is known; the AI and
 * password cards load in parallel behind their own skeletons, so a slow query never blocks the page.
 */
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const [user, settings, { denied }] = await Promise.all([requireUser(), getSettings(), searchParams]);
  return (
    <div className="min-h-screen">
      <AccountBand header={<SiteHeader siteName={settings.siteName} brand />}>
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <span className="animate-pop-in rounded-full ring-4 ring-white/25">
            <Avatar user={user} size={72} />
          </span>
          <div className="min-w-0 flex-1 animate-fade-up">
            <p className="text-sm font-medium text-emerald-200/80">Your account</p>
            <h1 className="truncate text-2xl font-bold tracking-tight text-white sm:text-[34px]">{user.name || user.email.split("@")[0]}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[15px] text-emerald-100/85">
              <span className="truncate">{user.email}</span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold text-white ring-1 ring-inset ring-white/20">
                {user.role === "admin" ? "Admin" : "Member"}
              </span>
            </p>
          </div>
          <div className="flex w-full animate-fade-up gap-2 sm:w-auto" style={{ animationDelay: "80ms" }}>
            {user.role === "admin" && (
              <Link
                href="/admin"
                className="flex-1 rounded-xl bg-white px-4 py-2.5 text-center text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50 active:scale-[0.97] sm:flex-none"
              >
                Admin panel
              </Link>
            )}
            <form action={logout} className="flex-1 sm:flex-none">
              <button className="w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-white ring-1 ring-inset ring-white/30 transition hover:bg-white/10 active:scale-[0.97]">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </AccountBand>

      <main className="mx-auto -mt-16 max-w-7xl px-4 pb-16 sm:-mt-20 sm:px-6">
        {denied && (
          <p role="alert" className="mb-5 animate-fade-up rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 shadow-sm ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30">
            The admin panel is only for admins. Ask an admin to give your account admin access.
          </p>
        )}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
          <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
            <Suspense fallback={<CardSkeleton tall />}>
              <AiKeySection user={user} />
            </Suspense>
            <Suspense fallback={<CardSkeleton />}>
              <PasswordSection userId={user.id} />
            </Suspense>
          </div>
          <aside className="flex flex-col gap-5 lg:sticky lg:top-6 lg:gap-6">
            <Suspense fallback={<CardSkeleton short />}>
              <AiUsesSection user={user} />
            </Suspense>
            <QuickLinks />
          </aside>
        </div>
      </main>
    </div>
  );
}

/* ---------------- Streamed sections (each fetches only what it needs) ---------------- */

async function AiKeySection({ user }: { user: User }) {
  const aiSettings = await getAiSettings();
  // The "Your AI key" card: only when AI is on and the site allows own keys (AI_KEYS_SECRET set).
  if (!aiSettings.enabled || !userKeysEnabled(aiSettings)) return null;
  const [savedKey, keyUsage] = await Promise.all([getMaskedUserKey(user.id), getUserKeyUsage(user.id)]);
  return (
    <div className="animate-fade-up">
      <AiKeyCard saved={savedKey} usage={keyUsage} />
    </div>
  );
}

async function AiUsesSection({ user }: { user: User }) {
  const [aiSettings, available] = await Promise.all([getAiSettings(), isAiAvailable()]);
  if (!available) return null;
  const status = await getAiUserStatus(user, aiSettings);
  if (!status.available) {
    if (!status.canAddKey) return null;
    return (
      <section className={`${ACCOUNT_CARD} animate-fade-up p-5 sm:p-6`}>
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">AI today</p>
        <p className="mt-2 text-lg font-bold tracking-tight">Add your key to use AI</p>
        <p className="mt-1 text-[13px] leading-5 text-neutral-500">
          {status.keyRequired ? "This site needs your own free Gemini key for AI features." : "The site's free AI uses are used up for today."}{" "}
          <a href="#ai-key" className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
            Add it here
          </a>
        </p>
      </section>
    );
  }
  const own = status.source === "user";
  const left = status.remaining ?? null;
  const limit = aiSettings.perUserDailyLimit;
  const pct = left === null || !limit ? 100 : Math.max(0, Math.min(100, (left / limit) * 100));
  return (
    <section className={`${ACCOUNT_CARD} animate-fade-up p-5 sm:p-6`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-neutral-400">AI today</p>
      {own ? (
        <>
          <p className="mt-2 text-2xl font-bold tracking-tight">Your own key</p>
          <p className="mt-1 text-[13px] leading-5 text-neutral-500">Polish with AI and the reply assistant use your key, so the site limit doesn&apos;t apply.</p>
        </>
      ) : (
        <>
          <p className="mt-2 flex items-baseline gap-1.5">
            <span className="text-[34px] font-bold leading-none tracking-tight tabular-nums">{left === null ? "∞" : left}</span>
            {left !== null && <span className="text-sm text-neutral-500">/ {limit} uses left</span>}
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
            <div
              className={`h-full rounded-full transition-[width] duration-700 ${pct > 30 ? "bg-emerald-500" : pct > 0 ? "bg-amber-500" : "bg-red-500"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-2.5 text-[13px] leading-5 text-neutral-500">For Polish with AI and the reply assistant. Resets at midnight UTC.</p>
        </>
      )}
    </section>
  );
}

async function PasswordSection({ userId }: { userId: number }) {
  const withPassword = await hasPassword(userId);
  return (
    <section className={`${ACCOUNT_CARD} animate-fade-up p-5 sm:p-6`}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">{withPassword ? "Change your password" : "Add a password"}</h2>
          <p className="mt-0.5 text-[13px] leading-5 text-neutral-500">
            {withPassword
              ? "You can sign in with Google or with your email and password."
              : "You sign in with Google. Add a password to also sign in with your email."}
          </p>
        </div>
        <div className="flex gap-1.5 text-xs font-medium">
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">Google ✓</span>
          <span
            className={`rounded-full px-2.5 py-1 ${
              withPassword
                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"
                : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800"
            }`}
          >
            Password {withPassword ? "✓" : "not set"}
          </span>
        </div>
      </div>
      <div className="max-w-lg">
        <PasswordForm hasPassword={withPassword} />
      </div>
    </section>
  );
}

function QuickLinks() {
  const links = [
    { href: "/", title: "Message checker", text: "Check a message before you send it" },
    { href: "/reply", title: "Reply assistant", text: "Draft a reply to a buyer" },
    { href: "/templates", title: "Templates", text: "Ready-made, policy-safe messages" },
  ];
  return (
    <nav aria-label="Quick links" className={`${ACCOUNT_CARD} animate-fade-up p-2`} style={{ animationDelay: "120ms" }}>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="group flex items-center justify-between gap-3 rounded-2xl px-4 py-3 transition hover:bg-emerald-50/70 dark:hover:bg-emerald-500/10"
        >
          <span className="min-w-0">
            <span className="block text-sm font-semibold group-hover:text-emerald-800 dark:group-hover:text-emerald-300">{l.title}</span>
            <span className="block truncate text-xs text-neutral-500">{l.text}</span>
          </span>
          <span aria-hidden className="text-neutral-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600">
            →
          </span>
        </Link>
      ))}
    </nav>
  );
}
