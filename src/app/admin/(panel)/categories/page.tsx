import { count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { PageHeader, buttonCls, cardCls, inputCls } from "@/components/admin/styles";
import { getCategories } from "@/lib/data";
import { moveCategory, renameCategory } from "../../actions";
import { AddCategoryForm, DeleteCategoryButton } from "./CategoryForms";

export default async function CategoriesAdmin() {
  const db = await getDb();
  const categories = await getCategories();
  const counts = await Promise.all(
    categories.map((c) =>
      db.select({ n: count() }).from(schema.templates).where(eq(schema.templates.categoryId, c.id)).then(([r]) => r.n),
    ),
  );

  return (
    <>
      <PageHeader title="Categories" description="Groups shown in the template browser, in this order." />
      <div className={`${cardCls} mb-6 p-4`}>
        <AddCategoryForm />
      </div>
      <div className={`${cardCls} overflow-hidden`}>
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {categories.map((c, i) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <div className="flex flex-col">
                <form action={moveCategory}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="dir" value="up" />
                  <button disabled={i === 0} aria-label="Move up" className="px-1 text-neutral-400 hover:text-neutral-900 disabled:opacity-30 dark:hover:text-white">
                    ▲
                  </button>
                </form>
                <form action={moveCategory}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="dir" value="down" />
                  <button
                    disabled={i === categories.length - 1}
                    aria-label="Move down"
                    className="px-1 text-neutral-400 hover:text-neutral-900 disabled:opacity-30 dark:hover:text-white"
                  >
                    ▼
                  </button>
                </form>
              </div>
              <form action={renameCategory} className="flex min-w-[220px] flex-1 gap-2">
                <input type="hidden" name="id" value={c.id} />
                <input name="title" defaultValue={c.title} className={inputCls} aria-label="Category name" />
                <button className={buttonCls("secondary")}>Rename</button>
              </form>
              <span className="w-24 text-right text-xs text-neutral-500">
                {counts[i]} template{counts[i] === 1 ? "" : "s"}
              </span>
              <DeleteCategoryButton id={c.id} title={c.title} />
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-xs text-neutral-500">Empty categories are hidden on the public site. A category can only be deleted when it has no templates.</p>
    </>
  );
}
