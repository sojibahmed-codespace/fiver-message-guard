import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { SIGNED_IN_HINT_OPTIONS, getCurrentUser } from "@/lib/auth";
import { SIGNED_IN_HINT_COOKIE } from "@/lib/session-token";

export const dynamic = "force-dynamic";

/** Shape returned to the browser: the signed-in user's public profile, or null. */
export type MeResponse = { name: string; email: string; avatarUrl: string; role: "admin" | "user" } | null;

/**
 * GET /api/me
 * The signed-in user for the static pages' header (and the checker's "Sign in to use AI").
 * Signed-out visitors cost no database query. Never cached: the answer is per person.
 * Also keeps the "fmg_signed_in" UI hint cookie in step with the real session
 * (for example for sessions created before the hint existed, or an expired session).
 */
export async function GET() {
  const user = await getCurrentUser();
  const body: MeResponse = user ? { name: user.name, email: user.email, avatarUrl: user.avatarUrl, role: user.role } : null;
  const res = NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });

  const hint = (await cookies()).get(SIGNED_IN_HINT_COOKIE)?.value === "1";
  if (user && !hint) res.cookies.set(SIGNED_IN_HINT_COOKIE, "1", SIGNED_IN_HINT_OPTIONS);
  if (!user && hint) res.cookies.delete(SIGNED_IN_HINT_COOKIE);
  return res;
}
