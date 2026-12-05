import Link from "next/link";
import { redirect } from "next/navigation";
import AuthCard from "@/components/admin/AuthCard";
import GoogleButton, { OrDivider } from "@/components/admin/GoogleButton";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/server";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export const metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(safeNext(next, user.role === "admin" ? "/admin" : "/account"));
  return (
    <AuthCard title="Sign in" subtitle="Sign in or create an account with Google.">
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error}
        </p>
      )}
      {isSupabaseConfigured() && <GoogleButton next={next ?? ""} />}
      <details className="group mt-1">
        <summary className="cursor-pointer list-none">
          <OrDivider />
          <p className="-mt-2 text-center text-xs text-neutral-500 group-open:hidden">
            <span className="underline underline-offset-2 hover:text-neutral-800 dark:hover:text-neutral-200">Sign in with email and password</span>
          </p>
        </summary>
        <div className="mt-2">
          <LoginForm next={next ?? ""} />
          <p className="mt-3 text-center text-xs text-neutral-500">
            Passwords are for accounts that set one on their account page.
          </p>
        </div>
      </details>
      <p className="mt-6 text-center text-xs text-neutral-500">
        <Link href="/" className="hover:text-neutral-800 dark:hover:text-neutral-200">← Back to the site</Link>
      </p>
    </AuthCard>
  );
}
