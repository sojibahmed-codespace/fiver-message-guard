import { boolean, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export type Role = "admin" | "user";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull().default(""),
  avatarUrl: text("avatar_url").notNull().default(""),
  /** "admin" can open the admin panel; "user" is a normal signed-in user. */
  role: text("role").$type<Role>().notNull().default("user"),
  /** Null until the user sets a password; until then they sign in with Google only. */
  passwordHash: text("password_hash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
});

export const categories = pgTable("categories", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const templates = pgTable("templates", {
  id: text("id").primaryKey(),
  categoryId: text("category_id")
    .notNull()
    .references(() => categories.id, { onUpdate: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  body: text("body").notNull(),
  published: boolean("published").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customRules = pgTable("custom_rules", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  /** One phrase per line. */
  phrases: text("phrases").notNull(),
  severity: text("severity").notNull(),
  category: text("category").notNull(),
  reason: text("reason").notNull().default(""),
  suggestion: text("suggestion").notNull().default(""),
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const dictionaryWords = pgTable("dictionary_words", {
  word: text("word").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

/** SQL that creates the tables above. Safe to run repeatedly. */
export const SCHEMA_SQL = [
  // The old admin-only accounts table, replaced by "users". Removes every old admin account.
  `DROP TABLE IF EXISTS admins`,
  `CREATE TABLE IF NOT EXISTS users (
    id serial PRIMARY KEY,
    email text NOT NULL UNIQUE,
    name text NOT NULL DEFAULT '',
    avatar_url text NOT NULL DEFAULT '',
    role text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    password_hash text,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_login_at timestamptz
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id text PRIMARY KEY,
    title text NOT NULL,
    sort_order integer NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS templates (
    id text PRIMARY KEY,
    category_id text NOT NULL REFERENCES categories(id) ON UPDATE CASCADE,
    title text NOT NULL,
    description text NOT NULL DEFAULT '',
    body text NOT NULL,
    published boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS custom_rules (
    id serial PRIMARY KEY,
    label text NOT NULL,
    phrases text NOT NULL,
    severity text NOT NULL,
    category text NOT NULL,
    reason text NOT NULL DEFAULT '',
    suggestion text NOT NULL DEFAULT '',
    enabled boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS dictionary_words (
    word text PRIMARY KEY,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL
  )`,
  // On Supabase, tables in the public schema are reachable through the Data API with the
  // public (publishable) key. Row Level Security with no policies blocks that access; the
  // app itself connects as the table owner through DATABASE_URL and is not affected.
  ...["users", "categories", "templates", "custom_rules", "dictionary_words", "settings"].map(
    (t) => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`,
  ),
];
