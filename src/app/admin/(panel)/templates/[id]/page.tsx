import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { PageHeader } from "@/components/admin/styles";
import { isAiAvailable } from "@/lib/ai/config";
import { getCategories, getPolicyConfig } from "@/lib/data";
import TemplateEditor from "../TemplateEditor";

export default async function EditTemplate({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  const [[template], categories, policy, aiAvailable] = await Promise.all([
    db.select().from(schema.templates).where(eq(schema.templates.id, id)),
    getCategories(),
    getPolicyConfig(),
    isAiAvailable(),
  ]);
  if (!template) notFound();
  return (
    <>
      <PageHeader title="Edit template" description={template.title} />
      <TemplateEditor template={template} categories={categories} policy={policy} aiAvailable={aiAvailable} />
    </>
  );
}
