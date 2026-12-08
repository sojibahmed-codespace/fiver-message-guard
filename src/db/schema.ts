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
  /* Usage, summed over every provider call this entry made (a retry is a second call). Null on older entries. */
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  /** "Thinking" tokens of reasoning models (Gemini thoughtsTokenCount, OpenAI reasoning_tokens). */
  thinkingTokens: integer("thinking_tokens"),
  totalTokens: integer("total_tokens"),
  /** Time spent waiting for the provider, in milliseconds. */
  durationMs: integer("duration_ms"),
  model: text("model"),
  /** Provider calls behind this entry: 1, or 2 when it was retried. Null on older entries (count as 1). */
  apiCalls: integer("api_calls"),
  /** Whose AI key answered: the site's ("site") or the user's own ("user"). Null on older rows (= site). */
  keySource: text("key_source").$type<KeySource>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Provider calls that failed (rate limit, timeout, provider error). Kept apart from ai_logs so
 * they never show up in the review list or the training data. Used by the admin "AI usage" page.
 */
export const aiErrors = pgTable("ai_errors", {
  id: serial("id").primaryKey(),
  /** "polish" | "reply" | "template" | "test" … */
  kind: text("kind").notNull(),
  /** AiError code: "invalid_key" | "quota" (429; older rows: "rate_limited") | "timeout" | "provider_error". */
  code: text("code").notNull(),
  /** HTTP status from the provider, when there was one (429 = rate limited). */
  httpStatus: integer("http_status"),
  model: text("model"),
  durationMs: integer("duration_ms"),
  /** Short reason, never containing the API key. */
  message: text("message").notNull().default(""),
  /** Whose AI key failed. Null on older rows (= site). */
  keySource: text("key_source").$type<KeySource>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type KeySource = "site" | "user";
export type UserKeyProvider = "gemini" | "openai-compatible";

/**
 * A user's own AI key ("Bring your own key"), one row per user. The key is stored only
 * encrypted (AES-256-GCM with AI_KEYS_SECRET); only src/lib/ai/keys.ts decrypts it.
 */
export const userAiKeys = pgTable("user_ai_keys", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").$type<UserKeyProvider>().notNull(),
  model: text("model").notNull(),
  /** Only for "openai-compatible", without a trailing slash. */
  baseUrl: text("base_url"),
  keyCiphertext: text("key_ciphertext").notNull(),
  keyIv: text("key_iv").notNull(),
  keyTag: text("key_tag").notNull(),
  /** The last 4 characters, to show "••••abcd". */
  keyLast4: text("key_last4").notNull(),
  /** "Use my key" switch. */
  enabled: boolean("enabled").notNull().default(true),
  /** "Use the site AI when my key fails" switch. */
  fallbackToSite: boolean("fallback_to_site").notNull().default(false),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  /** Friendly message of the last failure (never contains the key); cleared after a success. */
  lastError: text("last_error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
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
    /** Requests made with the user's own key (only the safety cap applies to them). */
    userKeyCount: integer("user_key_count").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

/**
 * Bump this whenever SCHEMA_SQL changes. Startup compares it with the version stored in
 * `settings` (key "schemaVersion") and runs SCHEMA_SQL only when they differ (see src/db/index.ts).
 * The stored value also includes a hash of SCHEMA_SQL, so a forgotten bump still runs the new SQL.
 */
export const SCHEMA_VERSION = 2;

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
  ...["input_tokens", "output_tokens", "thinking_tokens", "total_tokens", "duration_ms", "api_calls"].map(
    (c) => `ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS ${c} integer`,
  ),
  `ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS model text`,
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
  `CREATE TABLE IF NOT EXISTS ai_errors (
    id serial PRIMARY KEY,
    kind text NOT NULL,
    code text NOT NULL,
    http_status integer,
    model text,
    duration_ms integer,
    message text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS ai_errors_created_at_idx ON ai_errors (created_at DESC)`,
  // Bring your own key (Phase 3.5).
  `ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS key_source text CHECK (key_source IN ('site', 'user'))`,
  `ALTER TABLE ai_errors ADD COLUMN IF NOT EXISTS key_source text CHECK (key_source IN ('site', 'user'))`,
  `ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS user_key_count integer NOT NULL DEFAULT 0`,
  `CREATE TABLE IF NOT EXISTS user_ai_keys (
    user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    provider text NOT NULL CHECK (provider IN ('gemini', 'openai-compatible')),
    model text NOT NULL,
    base_url text,
    key_ciphertext text NOT NULL,
    key_iv text NOT NULL,
    key_tag text NOT NULL,
    key_last4 text NOT NULL,
    enabled boolean NOT NULL DEFAULT true,
    fallback_to_site boolean NOT NULL DEFAULT false,
    last_used_at timestamptz,
    last_error text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  // On Supabase, tables in the public schema are reachable through the Data API with the
  // public (publishable) key. Row Level Security with no policies blocks that access; the
  // app itself connects as the table owner through DATABASE_URL and is not affected.
  ...["users", "categories", "templates", "custom_rules", "dictionary_words", "settings", "ai_logs", "ai_usage", "ai_errors", "user_ai_keys"].map(
    (t) => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`,
  ),
];
