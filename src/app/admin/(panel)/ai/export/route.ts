import { requireAdmin } from "@/lib/auth";
import { getPolicyConfig } from "@/lib/data";
import { trainingLines } from "@/lib/ai/training";

export const dynamic = "force-dynamic";

/**
 * GET /admin/ai/export
 * Downloads the training file: one JSON object per line,
 * {"text", "label": "safe" | "risky", "category", "source": "polish" | "reply" | "example"}.
 * Admins only. Contains message texts only: no user ids or emails.
 */
export async function GET() {
  // The middleware only checks that someone is signed in; non-admins are sent to /account.
  await requireAdmin();

  const policy = await getPolicyConfig();
  const lines = trainingLines(policy);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await lines.next();
        if (done) return controller.close();
        controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      } catch (err) {
        console.error("Training export failed:", err instanceof Error ? err.message : err);
        controller.error(err);
      }
    },
  });

  const day = new Date().toISOString().slice(0, 10);
  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "content-disposition": `attachment; filename="fmg-training-${day}.jsonl"`,
      "cache-control": "no-store",
    },
  });
}
