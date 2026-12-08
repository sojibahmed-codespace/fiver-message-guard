/**
 * Cache tags for the public data (unstable_cache in src/lib/data.ts and src/lib/ai/config.ts).
 * Every admin action revalidates the tags of what it changed (see refreshSite() in
 * src/app/admin/action-utils.ts), so edits show on the site right away.
 */
export const TAG = {
  /** Site settings (name, hero texts). */
  site: "site",
  /** Templates and template categories. */
  templates: "templates",
  /** Custom rules and turned-off built-in rules. */
  policy: "policy",
  /** The site dictionary (words the spell checker accepts). */
  dictionary: "dictionary",
  /** The "ai" settings (on/off, limits, style guide). */
  ai: "ai",
} as const;

export type CacheTag = (typeof TAG)[keyof typeof TAG];

/** Safety net: cached data is refreshed at least this often (seconds), even without an admin edit. */
export const CACHE_SECONDS = 3600;
