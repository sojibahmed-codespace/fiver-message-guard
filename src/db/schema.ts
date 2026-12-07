import { boolean, date, integer, jsonb, pgTable, primaryKey, serial, smallint, text, timestamp } from "drizzle-orm/pg-core";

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

/** "example" = a training example an admin added by hand (not an AI request). */
export type AiKind = "polish" | "reply" | "template" | "example";
export type AiLogStatus = "new" | "approved" | "rejected";
/** Training label for the entry's input text: is the message safe or risky on Fiverr? */
export type AiLabel = "safe" | "risky";

/**
 * Every AI request and its answer, plus manual training examples (kind "example").
 * Approved entries become few-shot examples for later prompts and training data.
 */
export const aiLogs = pgTable("ai_logs", {
  id: serial("id").primaryKey(),
  /** Null once the user's account is deleted; the log stays for training. */
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  kind: text("kind").$type<AiKind>().notNull(),
  input: text("input").notNull(),
  /** Extra request details (intent, tone, ...). */
  context: jsonb("context").$type<Record<string, unknown>>().notNull().default({}),
  output: text("output").notNull(),
  /** True when the output had no high or medium issues left. */
  passedCheck: boolean("passed_check").notNull().default(false),
  /** 1 = thumbs up, -1 = thumbs down, null = not rated. */
  rating: smallint("rating"),
  status: text("status").$type<AiLogStatus>().notNull().default("new"),
  /** Admin-edited version of the output; wins over output when used as an example. */
  corrected: text("corrected"),
  /** "risky" or "safe" for the entry's input: set when a polish log is approved (from our rules) and for manual examples. */
  label: text("label").$type<AiLabel>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** AI requests per user per day (UTC), for the daily limits. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    count: integer("count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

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
  `CREATE TABLE IF NOT EXISTS ai_logs (
    id serial PRIMARY KEY,
    user_id integer REFERENCES users(id) ON DELETE SET NULL,
    kind text NOT NULL CHECK (kind IN ('polish', 'reply', 'template', 'example')),
    input text NOT NULL,
    context jsonb NOT NULL DEFAULT '{}'::jsonb,
    output text NOT NULL,
    passed_check boolean NOT NULL DEFAULT false,
    rating smallint CHECK (rating IN (1, -1)),
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'approved', 'rejected')),
    corrected text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS label text CHECK (label IN ('safe', 'risky'))`,
  // Older databases allow kind 'fix' ("Fix with AI", now "Polish with AI") and may lack
  // 'example'. Update the check and rename the old rows once; it reads the constraint first,
  // so normal startups don't lock the table.
  `DO $$ BEGIN
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'ai_logs'::regclass AND conname = 'ai_logs_kind_check'
        AND pg_get_constraintdef(oid) NOT LIKE '%polish%'
    ) THEN
      ALTER TABLE ai_logs DROP CONSTRAINT ai_logs_kind_check;
      UPDATE ai_logs SET kind = 'polish' WHERE kind = 'fix';
      ALTER TABLE ai_logs ADD CONSTRAINT ai_logs_kind_check CHECK (kind IN ('polish', 'reply', 'template', 'example'));
    END IF;
  END $$`,
  `CREATE INDEX IF NOT EXISTS ai_logs_user_id_idx ON ai_logs (user_id)`,
  `CREATE INDEX IF NOT EXISTS ai_logs_created_at_idx ON ai_logs (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS ai_logs_kind_status_idx ON ai_logs (kind, status, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS ai_usage (
    user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day date NOT NULL,
    count integer NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, day)
  )`,
  `CREATE INDEX IF NOT EXISTS ai_usage_day_idx ON ai_usage (day)`,
  // On Supabase, tables in the public schema are reachable through the Data API with the
  // public (publishable) key. Row Level Security with no policies blocks that access; the
  // app itself connects as the table owner through DATABASE_URL and is not affected.
  ...["users", "categories", "templates", "custom_rules", "dictionary_words", "settings", "ai_logs", "ai_usage"].map(
    (t) => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`,
  ),
];
