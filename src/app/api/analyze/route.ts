import { NextResponse } from "next/server";
import { analyzeMessage, splitMessages } from "@/lib/analyzer";
import { getPolicyConfig } from "@/lib/data";

/**
 * POST /api/analyze
 * Body: { message?: string; messages?: string[]; split?: boolean; customWords?: string[] }
 */
export async function POST(req: Request) {
  let body: { message?: string; messages?: string[]; split?: boolean; customWords?: string[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const custom = Array.isArray(body.customWords) ? body.customWords.map(String) : [];
  let list: string[] = [];
  if (Array.isArray(body.messages)) list = body.messages.map(String);
  else if (typeof body.message === "string") list = body.split ? splitMessages(body.message) : [body.message];

  if (!list.length) {
    return NextResponse.json({ error: "Provide `message` (string) or `messages` (string[])" }, { status: 400 });
  }

  const policy = await getPolicyConfig();
  const results = list.map((message) => {
    const r = analyzeMessage(message, custom, policy);
    return { message, verdict: r.verdict, score: r.score, counts: r.counts, findings: r.findings };
  });

  return NextResponse.json({
    total: results.length,
    flagged: results.filter((r) => r.verdict !== "safe").length,
    results,
  });
}
