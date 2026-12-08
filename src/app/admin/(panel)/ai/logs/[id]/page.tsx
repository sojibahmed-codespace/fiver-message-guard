import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmForm } from "@/components/admin/ui";
import { PageHeader, buttonCls, cardCls } from "@/components/admin/styles";
import { getLog } from "@/lib/ai/admin";
import { REPLY_INTENTS, REPLY_LENGTHS, REPLY_TONES } from "@/lib/ai/constants";
import { analyzeMessage } from "@/lib/analyzer";
import { getCategories, getPolicyConfig } from "@/lib/data";
import { CATEGORY_INFO, type Category } from "@/lib/rules";
import { deleteLog } from "../../../../ai-actions";
import { CheckMark, KIND_LABEL, LabelBadge, RatingMark, StatusBadge, formatDate } from "../../LogList";
import LogReview, { FindingList } from "./LogReview";

export const dynamic = "force-dynamic";

const labelOf = (list: readonly { id: string; label: string }[], id: unknown) =>
  typeof id === "string" ? (list.find((x) => x.id === id)?.label ?? id) : null;

function TextBlock({ title, text, note }: { title: string; text: string; note?: React.ReactNode }) {
  return (
    <section className={`${cardCls} p-5`}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {note}
      </div>
      <div className="whitespace-pre-wrap break-words rounded-lg bg-neutral-50 p-3 text-sm leading-6 dark:bg-neutral-950">
        {text || <span className="text-neutral-400">(empty)</span>}
      </div>
    </section>
  );
}

export default async function AiLogEntry({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [log, policy, categories] = await Promise.all([getLog(Number(id)), getPolicyConfig(), getCategories()]);
  if (!log) notFound();

  const ctx = log.context ?? {};
  const isExample = log.kind === "example";
  const final = log.corrected ?? log.output;
  // Examples: what our rules think of the message itself. AI answers: the check on the output.
  const checked = isExample ? log.input : log.output;
  const findings = analyzeMessage(checked, [], policy).findings;
  const passes = log.passedCheck || log.corrected !== null;

  const details: [string, React.ReactNode][] = [];
  if (log.kind === "reply") {
    const intent = labelOf(REPLY_INTENTS, ctx.intent);
    const tone = labelOf(REPLY_TONES, ctx.tone);
    const length = labelOf(REPLY_LENGTHS, ctx.length);
    if (intent) details.push(["Intent", intent]);
    if (tone || length) details.push(["Tone · length", [tone, length].filter(Boolean).join(" · ")]);
    if (typeof ctx.details === "string" && ctx.details) details.push(["Seller's details", ctx.details]);
  }
  if (log.kind === "template") {
    const cat = categories.find((c) => c.id === ctx.categoryId);
    if (cat) details.push(["Category", cat.title]);
    if (typeof ctx.title === "string" && ctx.title) details.push(["Title", ctx.title]);
    if (typeof ctx.description === "string" && ctx.description) details.push(["Description", ctx.description]);
  }
  if (isExample && typeof ctx.category === "string" && ctx.category in CATEGORY_INFO) {
    details.push(["Category", CATEGORY_INFO[ctx.category as Category].title]);
  }
  if (ctx.retried === true) details.push(["Retried", "Yes, the first answer still had issues"]);
  if (typeof ctx.model === "string") details.push(["Model", <span key="m" className="font-mono text-xs">{ctx.model}</span>]);

  const inputTitle = { polish: "Original message", reply: "Buyer's message", template: "Description", example: "Message" }[log.kind];

  return (
    <>
      <PageHeader
        title={`${KIND_LABEL[log.kind]} #${log.id}`}
        description={`${formatDate(log.createdAt)} · ${isExample ? "added by" : "by"} ${log.email ?? "a deleted user"}`}
        actions={
          <Link href={isExample || log.status === "approved" ? "/admin/ai/examples" : "/admin/ai/logs"} className={buttonCls("ghost")}>
            ← Back
          </Link>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <TextBlock title={inputTitle} text={log.input} note={isExample ? <LabelBadge label={log.label} /> : undefined} />
          {isExample ? (
            log.output && <TextBlock title="Safe version" text={log.output} />
          ) : (
            <TextBlock title={log.corrected ? "AI answer (before your correction)" : "AI answer"} text={log.output} note={<CheckMark passed={log.passedCheck} />} />
          )}
          {log.corrected && <TextBlock title="Your corrected version (used for learning)" text={log.corrected} note={<CheckMark passed />} />}
        </div>

        <div className="flex flex-col gap-4 xl:sticky xl:top-20">
          <section className={`${cardCls} p-5`}>
            <h2 className="mb-3 text-sm font-semibold">Review</h2>
            <dl className="mb-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-sm">
              <dt className="text-neutral-500">Status</dt>
              <dd>
                <StatusBadge status={log.status} />
              </dd>
              {!isExample && (
                <>
                  <dt className="text-neutral-500">User rating</dt>
                  <dd>
                    <RatingMark rating={log.rating} />
                  </dd>
                </>
              )}
              <dt className="text-neutral-500">Training label</dt>
              <dd>{log.label ? <LabelBadge label={log.label} /> : <span className="text-xs text-neutral-400">None</span>}</dd>
              {details.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-neutral-500">{k}</dt>
                  <dd className="break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <LogReview id={log.id} kind={log.kind} status={log.status} text={final} passes={passes} policy={policy} />
          </section>

          <section className={`${cardCls} p-5`}>
            <h2 className="mb-1 text-sm font-semibold">{isExample ? "What our rules say about the message" : "Policy check of the AI answer"}</h2>
            <p className="mb-3 text-xs text-neutral-500">With today&apos;s rules.</p>
            <FindingList findings={findings} cleanText={isExample ? "Our rules find nothing in this message." : undefined} />
          </section>

          <ConfirmForm action={deleteLog} fields={{ id: log.id, back: isExample ? "examples" : "logs" }} message="Delete this entry for good?">
            <button className={`${buttonCls("ghost")} text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10`}>Delete entry</button>
          </ConfirmForm>
        </div>
      </div>
    </>
  );
}
