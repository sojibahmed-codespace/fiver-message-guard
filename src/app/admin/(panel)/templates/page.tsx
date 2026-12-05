import Link from "next/link";
import { and, asc, eq, ilike, or, type SQL } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ConfirmForm } from "@/components/admin/ui";
import { PageHeader, buttonCls, cardCls, inputCls } from "@/components/admin/styles";
import { getCategories } from "@/lib/data";
import { deleteTemplate, toggleTemplate } from "../../actions";

export default async function TemplatesAdmin({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; saved?: string }>;
}) {
  const { q = "", category = "", saved } = await searchParams;
  const db = await getDb();
  const categories = await getCategories();

  const filters: SQL[] = [];
  if (category) filters.push(eq(schema.templates.categoryId, category));
  if (q.trim()) {
    const like = `%${q.trim()}%`;
    filters.push(or(ilike(schema.templates.title, like), ilike(schema.templates.body, like), ilike(schema.templates.description, like))!);
  }

  const rows = await db
    .select({
      id: schema.templates.id,
      title: schema.templates.title,
      description: schema.templates.description,
      published: schema.templates.published,
      updatedAt: schema.templates.updatedAt,
      categoryTitle: schema.categories.title,
    })
    .from(schema.templates)
    .innerJoin(schema.categories, eq(schema.templates.categoryId, schema.categories.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(schema.categories.sortOrder), asc(schema.templates.sortOrder), asc(schema.templates.title));

  return (
    <>
      <PageHeader
        title="Templates"
        description="Messages shown on the Templates page and in the checker."
        actions={
          <Link href="/admin/templates/new" className={buttonCls("primary")}>
            + New template
          </Link>
        }
      />

      {saved && (
        <p className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
          Template saved. It&apos;s live on the site now.
        </p>
      )}

      <form className={`${cardCls} mb-4 flex flex-wrap gap-2 p-3`}>
        <input name="q" defaultValue={q} placeholder="Search title or text…" className={`${inputCls} min-w-[200px] flex-1`} />
        <select name="category" defaultValue={category} className={`${inputCls} w-auto`}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <button className={buttonCls("secondary")}>Filter</button>
        {(q || category) && (
          <Link href="/admin/templates" className={buttonCls("ghost")}>
            Clear
          </Link>
        )}
      </form>

      <div className={`${cardCls} overflow-hidden`}>
        {rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-neutral-500">No templates found.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {rows.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Link href={`/admin/templates/${t.id}`} className="truncate font-medium hover:underline">
                      {t.title}
                    </Link>
                    {!t.published && (
                      <span className="shrink-0 rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] font-medium text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-neutral-500">
                    {t.categoryTitle} · {t.description || "No description"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Link href={`/admin/templates/${t.id}`} className={buttonCls("ghost")}>
                    Edit
                  </Link>
                  <form action={toggleTemplate}>
                    <input type="hidden" name="id" value={t.id} />
                    <button className={buttonCls("ghost")}>{t.published ? "Hide" : "Publish"}</button>
                  </form>
                  <ConfirmForm action={deleteTemplate} fields={{ id: t.id }} message={`Delete “${t.title}”? This can't be undone.`}>
                    <button className={`${buttonCls("ghost")} text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10`}>Delete</button>
                  </ConfirmForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="mt-3 text-xs text-neutral-500">
        {rows.length} template{rows.length === 1 ? "" : "s"}. Hidden templates aren&apos;t shown on the public site.
      </p>
    </>
  );
}
