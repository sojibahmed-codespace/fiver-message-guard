import { NextResponse, type NextRequest } from "next/server";
import { createSession, safeNext, upsertGoogleUser } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Google (via Supabase Auth) redirects here. Anyone with a Google account can
 * sign in: the first account ever becomes the admin, everyone else a normal user.
 */
export async function GET(req: NextRequest) {
  const { searchParams, origin } = req.nextUrl;
  const next = safeNext(searchParams.get("next"), "");
  const fail = (message: string) => {
    const url = new URL("/login", origin);
    url.searchParams.set("error", message);
    if (next) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  };

  const oauthError = searchParams.get("error_description") ?? searchParams.get("error");
  if (oauthError) return fail(oauthError);
  const code = searchParams.get("code");
  if (!code) return fail("Google sign-in was cancelled.");

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  // The app keeps its own session; the Supabase session is only used to verify the Google account.
  await supabase.auth.signOut({ scope: "local" });
  if (error || !data.user?.email) return fail(error?.message ?? "Could not verify your Google account.");

  const meta = data.user.user_metadata ?? {};
  const user = await upsertGoogleUser(
    data.user.email.toLowerCase(),
    String(meta.full_name ?? meta.name ?? ""),
    String(meta.avatar_url ?? meta.picture ?? ""),
  );
  await createSession(user);

  return NextResponse.redirect(new URL(next || (user.role === "admin" ? "/admin" : "/account"), origin));
}
