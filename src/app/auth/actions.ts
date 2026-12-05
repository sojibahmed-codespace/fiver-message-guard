"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  clearFailures,
  clientIp,
  createSession,
  destroySession,
  hashPassword,
  hasPassword,
  isLocked,
  recordFailure,
  requireUser,
  safeNext,
  verifyCredentials,
} from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string } | undefined;

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/** Starts "Continue with Google" through Supabase Auth. Finishes in /auth/callback. */
export async function signInWithGoogle(fd: FormData) {
  const h = await headers();
  const origin = h.get("origin") ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const callback = new URL("/auth/callback", origin);
  const next = safeNext(str(fd, "next"), "");
  if (next) callback.searchParams.set("next", next);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callback.toString(), queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) redirect(`/login?error=${encodeURIComponent(error?.message ?? "Google sign-in is unavailable.")}`);
  redirect(data.url);
}

const credentials = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

/** Email + password sign-in, for users who set a password on their account page. */
export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const ip = await clientIp();
  if (isLocked(ip)) return { error: "Too many failed attempts. Please try again in 15 minutes." };

  const parsed = credentials.safeParse({ email: str(fd, "email"), password: String(fd.get("password") ?? "") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };

  const user = await verifyCredentials(parsed.data.email, parsed.data.password);
  if (!user) {
    recordFailure(ip);
    return { error: "Incorrect email or password. If you signed up with Google, use Continue with Google." };
  }
  clearFailures(ip);
  await createSession(user);
  redirect(safeNext(str(fd, "next"), user.role === "admin" ? "/admin" : "/account"));
}

export async function logout() {
  await destroySession();
  redirect("/");
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (next.length < 8) return { error: "New password must be at least 8 characters." };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "New passwords don't match." };
  // Google-only users have no password yet, so there is nothing to confirm.
  if ((await hasPassword(me.id)) && !(await verifyCredentials(me.email, current))) {
    return { error: "Your current password is incorrect." };
  }
  const db = await getDb();
  await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, me.id));
  return { ok: "Password saved. You can now also sign in with your email and password." };
}
