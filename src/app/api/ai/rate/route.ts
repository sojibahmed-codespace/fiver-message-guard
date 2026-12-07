import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";

const bodySchema = z.object({
  id: z.number().int().positive(),
  rating: z.union([z.literal(1), z.literal(-1)]),
});

function fail(status: number, code: string, error: string) {
  return NextResponse.json({ error, code }, { status });
}

/**
 * POST /api/ai/rate
 * Body: { id: number, rating: 1 | -1 }
 * Saves a 👍 / 👎 for an AI answer. Only the user who made the request can rate it.
 */
export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return fail(401, "unauthorized", "Sign in to rate suggestions.");

    let json: unknown;
    try {
      json = await req.json();
    } catch {
      return fail(400, "invalid", "Invalid request.");
    }
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) return fail(400, "invalid", "Invalid request.");

    const db = await getDb();
    const [row] = await db
      .update(schema.aiLogs)
      .set({ rating: parsed.data.rating })
      .where(and(eq(schema.aiLogs.id, parsed.data.id), eq(schema.aiLogs.userId, user.id)))
      .returning({ id: schema.aiLogs.id });
    if (!row) return fail(404, "not_found", "This suggestion was not found.");

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/ai/rate failed:", err instanceof Error ? err.message : err);
    return fail(500, "server_error", "Something went wrong. Please try again.");
  }
}
