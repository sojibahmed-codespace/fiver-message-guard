import { PageHeader } from "@/components/admin/styles";
import { CATEGORY_INFO } from "@/lib/rules";
import RuleForm from "../RuleForm";

export default function NewRule() {
  const categories = Object.entries(CATEGORY_INFO).map(([id, c]) => ({ id, title: c.title }));
  return (
    <>
      <PageHeader title="Add blocked phrase" description="The checker will highlight these words in users' messages." />
      <RuleForm categories={categories} />
    </>
  );
}
