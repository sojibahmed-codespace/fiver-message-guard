import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { Avatar } from "@/components/Avatar";
import { buttonCls, cardCls } from "@/components/admin/styles";
import { hasPassword, requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { getAiUserStatus } from "@/lib/ai/access";
import { getAiSettings, isAiAvailable, userKeysEnabled } from "@/lib/ai/config";
import { getMaskedUserKey, getUserKeyUsage } from "@/lib/ai/keys";
import { logout } from "../auth/actions";
import AiKeyCard from "./AiKeyCard";
import PasswordForm from "./PasswordForm";

export const dynamic = "force-dynamic";

export const metadata = { title: "Your account", robots: { index: false } };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const [user, settings, aiSettings, { denied }] = await Promise.all([requireUser(), getSettings(), getAiSettings(), searchParams]);
  const aiAvailable = await isAiAvailable();
  // The "Your AI key" card: only when AI is on and the site allows own keys (AI_KEYS_SECRET set).
  const ownKeys = aiAvailable && userKeysEnabled(aiSettings);
  const [withPassword, aiStatus, savedKey, keyUsage] = await Promise.all([
    hasPassword(user.id),
    aiAvailable ? getAiUserStatus(user, aiSettings) : Promise.resolve(null),
    ownKeys ? getMaskedUserKey(user.id) : Promise.resolve(null),
    ownKeys ? getUserKeyUsage(user.id) : Promise.resolve(null),
  ]);
  const aiLeft = aiStatus?.remaining ?? null;
  return (
    <>
      <SiteHeader siteName={settings.siteName} />
      <main className="mx-auto max-w-3xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Your account</h1>

        {denied && (
          <p role="alert" className="mb-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            The admin panel is only for admins. Ask an admin to give your account admin access.
          </p>
        )}

        <section className={`${cardCls} mb-6 flex flex-wrap items-center gap-4 p-5`}>
          <Avatar user={user} size={48} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{user.name || user.email}</p>
            <p className="truncate text-sm text-neutral-500">{user.email}</p>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
              user.role === "admin"
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
            }`}
          >
            {user.role === "admin" ? "Admin" : "User"}
          </span>
          <div className="flex w-full gap-2 sm:w-auto">
            {user.role === "admin" && (
              <Link href="/admin" className={buttonCls("primary")}>
                Admin panel
              </Link>
            )}
            <form action={logout}>
              <button className={buttonCls("secondary")}>Sign out</button>
            </form>
          </div>
        </section>

        {ownKeys && keyUsage && <AiKeyCard saved={savedKey} usage={keyUsage} />}

        {aiStatus?.source === "site" && (
          <section className={`${cardCls} mb-6 flex flex-wrap items-center justify-between gap-3 p-5`}>
            <div>
              <h2 className="font-semibold">AI uses left today</h2>
              <p className="text-xs text-neutral-500">For “Polish with AI” and the reply assistant. Resets at midnight UTC.</p>
            </div>
            <p className="text-2xl font-semibold tabular-nums">
              {aiLeft === null ? (
                "Unlimited"
              ) : (
                <>
                  {aiLeft}
                  <span className="text-base font-normal text-neutral-500"> / {aiSettings.perUserDailyLimit}</span>
                </>
              )}
            </p>
          </section>
        )}

        <section className={`${cardCls} p-5`}>
          <h2 className="mb-1 font-semibold">{withPassword ? "Change your password" : "Set a password"}</h2>
          <p className="mb-4 text-xs text-neutral-500">
            {withPassword
              ? "You can sign in with Google or with your email and password."
              : "You sign in with Google. Optionally add a password to also sign in with your email and password."}
          </p>
          <PasswordForm hasPassword={withPassword} />
        </section>
      </main>
    </>
  );
}
