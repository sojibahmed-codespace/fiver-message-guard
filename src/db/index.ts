import "server-only";
import { createHash } from "node:crypto";
import { count } from "drizzle-orm";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";
import { SEED_CATEGORIES, SEED_TEMPLATES } from "@/lib/templates";

export type DB = NodePgDatabase<typeof schema>;
export { schema };

/** A connection plus a raw runner for multi-statement SQL scripts (one round-trip). */
interface Connection {
  db: DB;
  /** Runs several `;`-separated statements in one go, with no parameters. */
  runScript: (sql: string) => Promise<void>;
  /** Runs one query and returns its rows. */
  queryRows: (sql: string) => Promise<Record<string, unknown>[]>;
}

/**
 * Production: set DATABASE_URL to any Postgres database (for Supabase, the
 * "Transaction pooler" connection string).
 * Development: without DATABASE_URL a local PGlite database in ./.data is used.
 *
 * Uses node-postgres rather than postgres.js on purpose: postgres.js pipelines
 * queries when all its connections are busy, and Supabase's transaction pooler
 * stalls on pipelined queries, hanging the page. node-postgres queues them instead.
 */
async function connect(): Promise<Connection> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = (await import("pg")).default;
    const host = new URL(url).hostname;
    const pool = new Pool({
      connectionString: url,
      // Small on purpose: every serverless instance has its own pool.
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 15_000,
      maxLifetimeSeconds: 600,
      // Supabase requires TLS; its certificate is signed by Supabase's own CA.
      ssl: host.endsWith(".supabase.com") || host.endsWith(".supabase.co") ? { rejectUnauthorized: false } : undefined,
    });
    // An idle connection dropped by the server must not crash the process.
    pool.on("error", (err) => console.error("Postgres pool error:", err.message));
    return {
      db: drizzlePg(pool, { schema }),
      // Without parameters, node-postgres uses the simple query protocol, which allows many statements.
      runScript: async (text) => {
        await pool.query(text);
      },
      queryRows: async (text) => (await pool.query(text)).rows,
    };
  }
  if (process.env.VERCEL) {
    throw new Error("DATABASE_URL is not set. Add a Postgres connection string in your hosting settings.");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const fs = await import("node:fs");
  fs.mkdirSync(".data", { recursive: true });
  const client = new PGlite(".data/pglite");
  return {
    db: drizzle(client, { schema }) as unknown as DB,
    runScript: async (text) => {
      await client.exec(text);
    },
    queryRows: async (text) => (await client.query<Record<string, unknown>>(text)).rows,
  };
}

/** The stored schema version: SCHEMA_VERSION plus a hash of SCHEMA_SQL (a forgotten bump still counts as a change). */
const schemaVersion = `${schema.SCHEMA_VERSION}:${createHash("sha256").update(schema.SCHEMA_SQL.join("\n;\n")).digest("hex").slice(0, 12)}`;

/** The schema version stored in the database, or null (new database, or older app version). */
async function storedSchemaVersion(conn: Connection): Promise<string | null> {
  try {
    const [row] = await conn.queryRows(`SELECT value FROM settings WHERE key = 'schemaVersion'`);
    return typeof row?.value === "string" ? row.value : null;
  } catch {
    // The settings table doesn't exist yet.
    return null;
  }
}

/**
 * Makes sure the tables exist. Normal startups cost one query (the version check).
 * When SCHEMA_SQL changed, it runs as one script in one round-trip, under an advisory lock
 * so two cold starts can't run it at the same time; then the seed check.
 */
async function init(conn: Connection) {
  if ((await storedSchemaVersion(conn)) === schemaVersion) return;

  const version = schemaVersion.replace(/'/g, "''");
  // Several statements in one simple query run as one implicit transaction: if one fails,
  // everything is rolled back and the pooled connection stays usable (no explicit BEGIN left open).
  await conn.runScript(
    [
      // Any constant works; it only has to be the same for every instance of this app.
      "SELECT pg_advisory_xact_lock(724519001)",
      ...schema.SCHEMA_SQL,
      `INSERT INTO settings (key, value) VALUES ('schemaVersion', to_jsonb('${version}'::text))
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    ].join(";\n"),
  );
  await seedIfEmpty(conn.db);
}

/** Adds the starter categories and templates to an empty database. */
async function seedIfEmpty(db: DB) {
  const [{ n }] = await db.select({ n: count() }).from(schema.categories);
  if (n > 0) return;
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

/*
 * Kept on globalThis so dev hot reloads reuse one connection (PGlite allows only one).
 * The ready database is stored with the schema version it was checked against: when
 * SCHEMA_SQL changes while `npm run dev` keeps running, the next call runs init() again
 * on the same connection instead of using tables that don't exist yet.
 */
const g = globalThis as unknown as {
  __fmgConn?: Promise<Connection>;
  __fmgDb?: { version: string; db: Promise<DB> };
};

export function getDb(): Promise<DB> {
  if (g.__fmgDb?.version !== schemaVersion) {
    if (!g.__fmgConn) {
      const conn = connect();
      g.__fmgConn = conn;
      conn.catch(() => {
        if (g.__fmgConn === conn) g.__fmgConn = undefined;
      });
    }
    const db = g.__fmgConn.then(async (conn) => {
      await init(conn);
      return conn.db;
    });
    g.__fmgDb = { version: schemaVersion, db };
    db.catch(() => {
      if (g.__fmgDb?.db === db) g.__fmgDb = undefined;
    });
  }
  return g.__fmgDb.db;
}
