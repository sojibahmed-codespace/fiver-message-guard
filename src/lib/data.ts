import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { CustomRuleInput, PolicyConfig } from "@/lib/analyzer";
import type { Category, Severity } from "@/lib/rules";
import type { Template, TemplateCategoryInfo } from "@/lib/templates";

/* ------------------------------------------------------------------ */
/* Site settings                                                       */
/* ------------------------------------------------------------------ */

export interface SiteSettings {
  siteName: string;
  heroTitle: string;
  heroSubtitle: string;
  templatesIntro: string;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: "Fiverr Message Guard",
  heroTitle: "Check your message before you send it",
  heroSubtitle: "Problem words are highlighted right in your text, with a safer way to say it. Nothing leaves your browser.",
  templatesIntro:
    "Professional messages for every stage of an order. Each one follows Fiverr's rules. Fill in the blanks, then copy it or open it in the checker.",
};

export async function getSettings(): Promise<SiteSettings> {
  const db = await getDb();
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, "site"));
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<SiteSettings>) ?? {}) };
}

export async function getDisabledRuleIds(): Promise<string[]> {
  const db = await getDb();
  const [row] = await db.select().from(schema.settings).where(eq(schema.settings.key, "disabledRules"));
  return Array.isArray(row?.value) ? (row.value as string[]) : [];
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

export async function getCategories(): Promise<(TemplateCategoryInfo & { sortOrder: number })[]> {
  const db = await getDb();
  return db
    .select({ id: schema.categories.id, title: schema.categories.title, sortOrder: schema.categories.sortOrder })
    .from(schema.categories)
    .orderBy(asc(schema.categories.sortOrder), asc(schema.categories.title));
}

export async function getPublishedTemplates(): Promise<Template[]> {
  const db = await getDb();
  const rows = await db
    .select({
      id: schema.templates.id,
      category: schema.templates.categoryId,
      title: schema.templates.title,
      description: schema.templates.description,
      body: schema.templates.body,
    })
    .from(schema.templates)
    .innerJoin(schema.categories, eq(schema.templates.categoryId, schema.categories.id))
    .where(eq(schema.templates.published, true))
    .orderBy(asc(schema.categories.sortOrder), asc(schema.templates.sortOrder), asc(schema.templates.title));
  return rows;
}

/* ------------------------------------------------------------------ */
/* Policy                                                              */
/* ------------------------------------------------------------------ */

export function splitPhrases(phrases: string): string[] {
  return phrases
    .split(/[\n,]/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export async function getCustomRules(): Promise<CustomRuleInput[]> {
  const db = await getDb();
  const rows = await db.select().from(schema.customRules).where(eq(schema.customRules.enabled, true));
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    phrases: splitPhrases(r.phrases),
    severity: r.severity as Severity,
    category: r.category as Category,
    reason: r.reason,
    suggestion: r.suggestion,
  }));
}

export async function getPolicyConfig(): Promise<PolicyConfig> {
  const [customRules, disabledRuleIds] = await Promise.all([getCustomRules(), getDisabledRuleIds()]);
  return { customRules, disabledRuleIds };
}

export async function getDictionary(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.select({ word: schema.dictionaryWords.word }).from(schema.dictionaryWords).orderBy(asc(schema.dictionaryWords.word));
  return rows.map((r) => r.word);
}

/** Everything the public checker needs, in one call. */
export async function getPublicData() {
  const [settings, policy, dictionary, templates, categories] = await Promise.all([
    getSettings(),
    getPolicyConfig(),
    getDictionary(),
    getPublishedTemplates(),
    getCategories(),
  ]);
  const used = new Set(templates.map((t) => t.category));
  return {
    settings,
    policy,
    dictionary,
    templates,
    categories: categories.filter((c) => used.has(c.id)).map(({ id, title }) => ({ id, title })),
  };
}
