import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import type { CacheTag } from "@/lib/cache-tags";
import type { z } from "zod";

/** Shared by the admin server actions (actions.ts, ai-actions.ts). */

export type FormState = { error?: string; ok?: string } | undefined;

/**
 * After an admin change: clears the cached data for the given tags (what changed, see
 * src/lib/cache-tags.ts) and re-renders the pages, so the change shows on the site right away.
 */
export function refreshSite(tag: CacheTag, ...more: CacheTag[]) {
  for (const t of [tag, ...more]) revalidateTag(t);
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
