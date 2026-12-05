import "server-only";
import { count, sql } from "drizzle-orm";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { SEED_CATEGORIES, SEED_TEMPLATES } from "@/lib/templates";

export type DB = NodePgDatabase<typeof schema>;
export { schema };

/**
 * Production: set DATABASE_URL to any Postgres database (for Supabase, the
 * "Transaction pooler" connection string).
 * Development: without DATABASE_URL a local PGlite database in ./.data is used.
 *
 * Uses node-postgres rather than postgres.js on purpose: postgres.js pipelines
 * queries when all its connections are busy, and Supabase's transaction pooler
 * stalls on pipelined queries, hanging the page. node-postgres queues them instead.
 */
async function connect(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = (await import("pg")).default;
    const host = new URL(url).hostname;
    const pool = new Pool({
      connectionString: url,
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 15_000,
      maxLifetimeSeconds: 600,
      // Supabase requires TLS; its certificate is signed by Supabase's own CA.
      ssl: host.endsWith(".supabase.com") || host.endsWith(".supabase.co") ? { rejectUnauthorized: false } : undefined,
    });
    // An idle connection dropped by the server must not crash the process.
    pool.on("error", (err) => console.error("Postgres pool error:", err.message));
    return drizzlePg(pool, { schema });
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
