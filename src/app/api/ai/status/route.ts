import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getAiUserStatus } from "@/lib/ai/access";
import type { AiUserStatus } from "@/lib/ai/constants";
import { getAiSettings } from "@/lib/ai/config";

export const dynamic = "force-dynamic";

/** Shape returned to the browser: null when signed out. Never contains a key. */
export type AiStatusResponse = AiUserStatus | null;

/**
 * GET /api/ai/status
 * For the static checker page: whether AI works for the signed-in user, with which key
 * ("Your key" / "Site AI · N left"), and whether they can add their own key. Per person, never cached.
 */
export async function GET() {
  const user = await getCurrentUser();
  const body: AiStatusResponse = user ? await getAiUserStatus(user, await getAiSettings()) : null;
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
