import { asc, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Avatar } from "@/components/UserMenu";
import { ConfirmForm } from "@/components/admin/ui";
import { PageHeader, buttonCls, cardCls } from "@/components/admin/styles";
import { requireAdmin } from "@/lib/auth";
import { removeUser, setUserRole } from "../../actions";

export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

export default async function UsersAdmin() {
  const me = await requireAdmin();
  const db = await getDb();
  const users = await db
    .select({
      id: schema.users.id,
      email: schema.users.email,
      name: schema.users.name,
      avatarUrl: schema.users.avatarUrl,
      role: schema.users.role,
      createdAt: schema.users.createdAt,
      lastLoginAt: schema.users.lastLoginAt,
      hasPassword: sql<boolean>`${schema.users.passwordHash} is not null`,
    })
    .from(schema.users)
    .orderBy(sql`case when ${schema.users.role} = 'admin' then 0 else 1 end`, asc(schema.users.createdAt));
  const adminCount = users.filter((u) => u.role === "admin").length;

  return (
    <>
      <PageHeader
        title="Users"
        description={`${users.length} account${users.length === 1 ? "" : "s"} · ${adminCount} admin${adminCount === 1 ? "" : "s"}. Anyone can sign up with Google as a normal user. Make someone an admin to give them access to this panel.`}
      />
      <section className={cardCls}>
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {users.map((u) => {
            const isMe = u.id === me.id;
            return (
              <li key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <Avatar user={u} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {u.name || u.email}
                    {isMe && <span className="ml-1.5 text-xs font-normal text-neutral-500">(you)</span>}
                  </p>
                  <p className="truncate text-xs text-neutral-500">
                    {u.email} · joined {dateFmt.format(u.createdAt)}
                    {u.lastLoginAt && <> · last sign-in {dateFmt.format(u.lastLoginAt)}</>}
                    {!u.hasPassword && " · Google sign-in"}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    u.role === "admin"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                  }`}
                >
                  {u.role === "admin" ? "Admin" : "User"}
                </span>
                {!isMe && (
                  <div className="flex gap-1">
                    {u.role === "admin" ? (
                      <ConfirmForm action={setUserRole} fields={{ id: u.id, role: "user" }} message={`Remove admin access from ${u.email}? They stay a normal user.`}>
                        <button className={buttonCls("ghost")}>Make user</button>
                      </ConfirmForm>
                    ) : (
                      <ConfirmForm action={setUserRole} fields={{ id: u.id, role: "admin" }} message={`Make ${u.email} an admin? They will be able to change everything in this panel.`}>
                        <button className={buttonCls("secondary")}>Make admin</button>
                      </ConfirmForm>
                    )}
                    <ConfirmForm action={removeUser} fields={{ id: u.id }} message={`Delete ${u.email}'s account? If they sign in again they come back as a normal user.`}>
                      <button className={`${buttonCls("ghost")} text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10`}>Delete</button>
                    </ConfirmForm>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <p className="mt-3 text-xs text-neutral-500">You can&apos;t change your own role or delete yourself, so the panel always keeps at least one admin.</p>
    </>
  );
}
