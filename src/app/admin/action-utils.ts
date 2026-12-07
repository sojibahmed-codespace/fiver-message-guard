import "server-only";
import { revalidatePath } from "next/cache";
import type { z } from "zod";

/** Shared by the admin server actions (actions.ts, ai-actions.ts). */

export type FormState = { error?: string; ok?: string } | undefined;

/** Public pages read from the database, so refresh them after every change. */
export function refreshSite() {
  revalidatePath("/", "layout");
}

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 48) || "item"
  );
}

export const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
export const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Please check the form.";
