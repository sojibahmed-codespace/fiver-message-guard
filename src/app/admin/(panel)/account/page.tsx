import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ConfirmForm } from "@/components/admin/ui";
import { PageHeader, buttonCls, cardCls } from "@/components/admin/styles";
import { requireAdmin } from "@/lib/auth";
import { removeAdmin } from "../../actions";
import { AddAdminForm, ChangePasswordForm } from "./AccountForms";

export default async function AccountAdmin() {
  const me = await requireAdmin();
  const db = await getDb();
  const admins = await db
    .select({ id: schema.admins.id, email: schema.admins.email, name: schema.admins.name, createdAt: schema.admins.createdAt })
    .from(schema.admins)
    .orderBy(asc(schema.admins.createdAt));

  return (
    <>
      <PageHeader title="Admins & password" description="Manage who can sign in to this admin panel." />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section className={`${cardCls} p-5`}>
          <h2 className="mb-4 font-semibold">Change your password</h2>
          <ChangePasswordForm />
        </section>

        <section className={`${cardCls} p-5`}>
          <h2 className="mb-3 font-semibold">Admin accounts</h2>
          <ul className="mb-5 divide-y divide-neutral-200 dark:divide-neutral-800">
            {admins.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-100 text-sm font-semibold uppercase text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {(a.name || a.email)[0]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {a.name || a.email}
                    {a.id === me.id && <span className="ml-1.5 text-xs font-normal text-neutral-500">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-neutral-500">{a.email}</p>
                </div>
                {a.id !== me.id && (
                  <ConfirmForm action={removeAdmin} fields={{ id: a.id }} message={`Remove ${a.email}? They won't be able to sign in anymore.`}>
                    <button className={`${buttonCls("ghost")} text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10`}>Remove</button>
                  </ConfirmForm>
                )}
              </li>
            ))}
          </ul>
          <h3 className="mb-3 text-sm font-semibold">Add another admin</h3>
          <AddAdminForm />
        </section>
      </div>
    </>
  );
}
