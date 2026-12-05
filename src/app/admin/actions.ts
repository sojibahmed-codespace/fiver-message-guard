"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  adminCount,
  clearFailures,
  clientIp,
  createSession,
  destroySession,
  hashPassword,
  isLocked,
  recordFailure,
  requireAdmin,
  verifyCredentials,
} from "@/lib/auth";
import { DEFAULT_SETTINGS, getDisabledRuleIds } from "@/lib/data";
import { CATEGORY_INFO, RULES } from "@/lib/rules";

export type FormState = { error?: string; ok?: string } | undefined;

/** Public pages read from the database, so refresh them after every change. */
function refreshSite() {
  revalidatePath("/", "layout");
}

function slugify(text: string) {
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

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const firstError = (e: z.ZodError) => e.issues[0]?.message ?? "Please check the form.";

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

const credentials = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const ip = await clientIp();
  if (isLocked(ip)) return { error: "Too many failed attempts. Please try again in 15 minutes." };

  const parsed = credentials.safeParse({ email: str(fd, "email"), password: String(fd.get("password") ?? "") });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const admin = await verifyCredentials(parsed.data.email, parsed.data.password);
  if (!admin) {
    recordFailure(ip);
    return { error: "Incorrect email or password." };
  }
  clearFailures(ip);
  await createSession(admin);

  const next = str(fd, "next");
  redirect(next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin");
}

export async function logout() {
  await destroySession();
  redirect("/admin/login");
}

const newAdmin = z.object({
  name: z.string().max(80),
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(8, "Password must be at least 8 characters."),
});

export async function setupFirstAdmin(_: FormState, fd: FormData): Promise<FormState> {
  if ((await adminCount()) > 0) return { error: "An admin account already exists. Please sign in." };
  const parsed = newAdmin.safeParse({ name: str(fd, "name"), email: str(fd, "email"), password: String(fd.get("password") ?? "") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  if (parsed.data.password !== String(fd.get("confirm") ?? "")) return { error: "Passwords don't match." };

  const db = await getDb();
  const [admin] = await db
    .insert(schema.admins)
    .values({
      name: parsed.data.name,
      email: parsed.data.email.toLowerCase(),
      passwordHash: await hashPassword(parsed.data.password),
    })
    .returning({ id: schema.admins.id, email: schema.admins.email, name: schema.admins.name });
  await createSession(admin);
  redirect("/admin");
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

const templateSchema = z.object({
  title: z.string().min(2, "Add a title.").max(120),
  description: z.string().max(200),
  categoryId: z.string().min(1, "Choose a category."),
  body: z.string().min(10, "The message is too short.").max(5000),
  published: z.boolean(),
});

export async function saveTemplate(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = templateSchema.safeParse({
    title: str(fd, "title"),
    description: str(fd, "description"),
    categoryId: str(fd, "categoryId"),
    body: String(fd.get("body") ?? "").replace(/\r\n/g, "\n").trim(),
    published: fd.get("published") === "on",
  });
  if (!parsed.success) return { error: firstError(parsed.error) };

  const db = await getDb();
  const id = str(fd, "id");
  if (id) {
    await db
      .update(schema.templates)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(schema.templates.id, id));
  } else {
    const [{ max }] = await db
      .select({ max: sql<number>`coalesce(max(${schema.templates.sortOrder}), 0)` })
      .from(schema.templates);
    await db.insert(schema.templates).values({
      ...parsed.data,
      id: `${slugify(parsed.data.title)}-${Math.random().toString(36).slice(2, 6)}`,
      sortOrder: Number(max) + 1,
    });
  }
  refreshSite();
  redirect("/admin/templates?saved=1");
}

export async function deleteTemplate(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(schema.templates).where(eq(schema.templates.id, str(fd, "id")));
  refreshSite();
  revalidatePath("/admin/templates");
}

export async function toggleTemplate(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db
    .update(schema.templates)
    .set({ published: sql`not ${schema.templates.published}`, updatedAt: new Date() })
    .where(eq(schema.templates.id, str(fd, "id")));
  refreshSite();
  revalidatePath("/admin/templates");
}

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

export async function createCategory(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const title = str(fd, "title");
  if (title.length < 2) return { error: "Category name is too short." };
  const db = await getDb();
  const id = slugify(title);
  const [exists] = await db.select({ id: schema.categories.id }).from(schema.categories).where(eq(schema.categories.id, id));
  if (exists) return { error: "A category with this name already exists." };
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${schema.categories.sortOrder}), 0)` })
    .from(schema.categories);
  await db.insert(schema.categories).values({ id, title, sortOrder: Number(max) + 1 });
  refreshSite();
  return { ok: `Added “${title}”.` };
}

export async function renameCategory(fd: FormData) {
  await requireAdmin();
  const title = str(fd, "title");
  if (title.length < 2) return;
  const db = await getDb();
  await db.update(schema.categories).set({ title }).where(eq(schema.categories.id, str(fd, "id")));
  refreshSite();
}

export async function moveCategory(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  const rows = await db.select().from(schema.categories).orderBy(schema.categories.sortOrder, schema.categories.title);
  const i = rows.findIndex((r) => r.id === str(fd, "id"));
  const j = str(fd, "dir") === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= rows.length) return;
  [rows[i], rows[j]] = [rows[j], rows[i]];
  for (const [k, r] of rows.entries()) {
    if (r.sortOrder !== k) await db.update(schema.categories).set({ sortOrder: k }).where(eq(schema.categories.id, r.id));
  }
  refreshSite();
}

export async function deleteCategory(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const id = str(fd, "id");
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.templates).where(eq(schema.templates.categoryId, id));
  if (n > 0) return { error: `This category still has ${n} template${n > 1 ? "s" : ""}. Move or delete them first.` };
  await db.delete(schema.categories).where(eq(schema.categories.id, id));
  refreshSite();
  return { ok: "Category deleted." };
}

/* ------------------------------------------------------------------ */
/* Policy rules                                                        */
/* ------------------------------------------------------------------ */

const ruleSchema = z.object({
  label: z.string().min(2, "Add a name for the rule.").max(80),
  phrases: z.string().min(1, "Add at least one word or phrase."),
  severity: z.enum(["high", "medium", "low"]),
  category: z.enum(Object.keys(CATEGORY_INFO) as [string, ...string[]]),
  reason: z.string().max(300),
  suggestion: z.string().max(300),
  enabled: z.boolean(),
});

export async function saveRule(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = ruleSchema.safeParse({
    label: str(fd, "label"),
    phrases: str(fd, "phrases"),
    severity: str(fd, "severity"),
    category: str(fd, "category"),
    reason: str(fd, "reason"),
    suggestion: str(fd, "suggestion"),
    enabled: fd.get("enabled") === "on",
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const db = await getDb();
  const id = Number(str(fd, "id"));
  if (id) await db.update(schema.customRules).set(parsed.data).where(eq(schema.customRules.id, id));
  else await db.insert(schema.customRules).values(parsed.data);
  refreshSite();
  redirect("/admin/rules?saved=1");
}

export async function deleteRule(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(schema.customRules).where(eq(schema.customRules.id, Number(str(fd, "id"))));
  refreshSite();
  revalidatePath("/admin/rules");
}

export async function toggleCustomRule(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db
    .update(schema.customRules)
    .set({ enabled: sql`not ${schema.customRules.enabled}` })
    .where(eq(schema.customRules.id, Number(str(fd, "id"))));
  refreshSite();
  revalidatePath("/admin/rules");
}

export async function toggleBuiltInRule(fd: FormData) {
  await requireAdmin();
  const ruleId = str(fd, "ruleId");
  if (!RULES.some((r) => r.id === ruleId)) return;
  const disabled = new Set(await getDisabledRuleIds());
  if (disabled.has(ruleId)) disabled.delete(ruleId);
  else disabled.add(ruleId);
  const db = await getDb();
  await db
    .insert(schema.settings)
    .values({ key: "disabledRules", value: [...disabled] })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: [...disabled] } });
  refreshSite();
  revalidatePath("/admin/rules");
}

/* ------------------------------------------------------------------ */
/* Dictionary                                                          */
/* ------------------------------------------------------------------ */

export async function addWords(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const words = [
    ...new Set(
      str(fd, "words")
        .split(/[\s,]+/)
        .map((w) => w.trim().toLowerCase())
        .filter((w) => /^[a-z][a-z'’-]{0,39}$/.test(w)),
    ),
  ];
  if (!words.length) return { error: "Add one or more words (letters only), separated by commas or spaces." };
  const db = await getDb();
  await db
    .insert(schema.dictionaryWords)
    .values(words.map((word) => ({ word })))
    .onConflictDoNothing();
  refreshSite();
  return { ok: `Added ${words.length} word${words.length > 1 ? "s" : ""}.` };
}

export async function removeWord(fd: FormData) {
  await requireAdmin();
  const db = await getDb();
  await db.delete(schema.dictionaryWords).where(eq(schema.dictionaryWords.word, str(fd, "word")));
  refreshSite();
  revalidatePath("/admin/dictionary");
}

/* ------------------------------------------------------------------ */
/* Site settings                                                       */
/* ------------------------------------------------------------------ */

const settingsSchema = z.object({
  siteName: z.string().min(2, "Site name is too short.").max(60),
  heroTitle: z.string().min(2, "Headline is too short.").max(120),
  heroSubtitle: z.string().max(300),
  templatesIntro: z.string().max(400),
});

export async function saveSettings(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = settingsSchema.safeParse({
    siteName: str(fd, "siteName") || DEFAULT_SETTINGS.siteName,
    heroTitle: str(fd, "heroTitle") || DEFAULT_SETTINGS.heroTitle,
    heroSubtitle: str(fd, "heroSubtitle"),
    templatesIntro: str(fd, "templatesIntro"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const db = await getDb();
  await db
    .insert(schema.settings)
    .values({ key: "site", value: parsed.data })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value: parsed.data } });
  refreshSite();
  return { ok: "Settings saved." };
}

/* ------------------------------------------------------------------ */
/* Admin accounts                                                      */
/* ------------------------------------------------------------------ */

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireAdmin();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (next.length < 8) return { error: "New password must be at least 8 characters." };
  if (next !== String(fd.get("confirm") ?? "")) return { error: "New passwords don't match." };
  if (!(await verifyCredentials(me.email, current))) return { error: "Your current password is incorrect." };
  const db = await getDb();
  await db.update(schema.admins).set({ passwordHash: await hashPassword(next) }).where(eq(schema.admins.id, me.id));
  return { ok: "Password updated." };
}

export async function addAdmin(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = newAdmin.safeParse({ name: str(fd, "name"), email: str(fd, "email"), password: String(fd.get("password") ?? "") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const db = await getDb();
  const email = parsed.data.email.toLowerCase();
  const [exists] = await db.select({ id: schema.admins.id }).from(schema.admins).where(eq(schema.admins.email, email));
  if (exists) return { error: "An admin with this email already exists." };
  await db.insert(schema.admins).values({ name: parsed.data.name, email, passwordHash: await hashPassword(parsed.data.password) });
  revalidatePath("/admin/account");
  return { ok: `Added ${email}.` };
}

export async function removeAdmin(fd: FormData) {
  const me = await requireAdmin();
  const id = Number(str(fd, "id"));
  if (id === me.id) return;
  const db = await getDb();
  await db.delete(schema.admins).where(and(eq(schema.admins.id, id), ne(schema.admins.id, me.id)));
  revalidatePath("/admin/account");
}
