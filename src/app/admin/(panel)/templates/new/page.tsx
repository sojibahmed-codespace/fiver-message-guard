import { PageHeader } from "@/components/admin/styles";
import { isAiAvailable } from "@/lib/ai/config";
import { getCategories, getPolicyConfig } from "@/lib/data";
import TemplateEditor from "../TemplateEditor";

export default async function NewTemplate() {
  const [categories, policy, aiAvailable] = await Promise.all([getCategories(), getPolicyConfig(), isAiAvailable()]);
  return (
    <>
      <PageHeader title="New template" description="Write a reusable message. The policy check updates as you type." />
      <TemplateEditor categories={categories} policy={policy} aiAvailable={aiAvailable} />
    </>
  );
}
