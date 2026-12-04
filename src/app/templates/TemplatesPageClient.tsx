"use client";

import { useRouter } from "next/navigation";
import TemplateBrowser from "@/components/TemplateBrowser";
import { HANDOFF_KEY } from "@/components/MessageChecker";

export default function TemplatesPageClient() {
  const router = useRouter();
  return (
    <TemplateBrowser
      variant="page"
      useLabel="Open in checker"
      onUse={(text) => {
        try {
          sessionStorage.setItem(HANDOFF_KEY, text);
        } catch {}
        router.push("/");
      }}
    />
  );
}
