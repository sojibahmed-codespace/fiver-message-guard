import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { PageHeader } from "@/components/admin/styles";
import { CATEGORY_INFO } from "@/lib/rules";
import RuleForm from "../RuleForm";

export default async function EditRule({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  const [rule] = await db.select().from(schema.customRules).where(eq(schema.customRules.id, Number(id) || 0));
  if (!rule) notFound();
  const categories = Object.entries(CATEGORY_INFO).map(([cid, c]) => ({ id: cid, title: c.title }));
  return (
    <>
      <PageHeader title="Edit rule" description={rule.label} />
      <RuleForm rule={rule} categories={categories} />
    </>
  );
}
