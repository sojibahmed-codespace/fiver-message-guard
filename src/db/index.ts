import "server-only";
import { count, sql } from "drizzle-orm";
import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import bcrypt from "bcryptjs";
import * as schema from "./schema";
import { SEED_CATEGORIES, SEED_TEMPLATES } from "@/lib/templates";

export type DB = PostgresJsDatabase<typeof schema>;
export { schema };

/**
 * Production: set DATABASE_URL to any Postgres database.
 * Development: without DATABASE_URL a local PGlite database in ./.data is used.
 */
async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const client = postgres(url, { prepare: false, max: 5 });
    return drizzlePg(client, { schema });
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set. Add a Postgres connection string in your hosting settings.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const fs = await import("node:fs");
  fs.mkdirSync(".data", { recursive: true });
  const client = new PGlite(".data/pglite");
  return drizzle(client, { schema }) as unknown as DB;
}

async function init(db: DB) {
  for (const stmt of schema.SCHEMA_SQL) await db.execute(sql.raw(stmt));

  const [{ n }] = await db.select({ n: count() }).from(schema.categories);
  if (n === 0) {
    await db
      .insert(schema.categories)
      .values(SEED_CATEGORIES.map((c, i) => ({ id: c.id, title: c.title, sortOrder: i })))
      .onConflictDoNothing();
    await db
      .insert(schema.templates)
      .values(
        SEED_TEMPLATES.map((t, i) => ({
          id: t.id,
          categoryId: t.category,
          title: t.title,
          description: t.description,
          body: t.body,
          sortOrder: i,
        })),
      )
      .onConflictDoNothing();
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const [{ a }] = await db.select({ a: count() }).from(schema.admins);
    if (a === 0) {
      await db
        .insert(schema.admins)
        .values({ email, name: "Admin", passwordHash: await bcrypt.hash(password, 12) })
        .onConflictDoNothing();
    }
  }
}

const g = globalThis as unknown as { __fmgDb?: Promise<DB> };

export function getDb(): Promise<DB> {
  g.__fmgDb ??= connect().then(async (db) => {
    await init(db);
    return db;
  });
  g.__fmgDb.catch(() => (g.__fmgDb = undefined));
  return g.__fmgDb;
}
