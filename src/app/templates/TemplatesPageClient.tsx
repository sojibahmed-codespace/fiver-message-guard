"use client";

import { useRouter } from "next/navigation";
import TemplateBrowser from "@/components/TemplateBrowser";
import { handOff } from "@/lib/handoff";
import type { Template, TemplateCategoryInfo } from "@/lib/templates";

export default function TemplatesPageClient({
  templates,
  categories,
}: {
  templates: Template[];
  categories: TemplateCategoryInfo[];
}) {
  const router = useRouter();
  return (
    <TemplateBrowser
      templates={templates}
      categories={categories}
      variant="page"
      useLabel="Open in checker"
      onUse={(text) => {
        handOff(text, "template");
        router.push("/");
      }}
    />
  );
}
