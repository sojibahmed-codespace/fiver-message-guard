# Fiverr Message Guard

Next.js app that checks Fiverr messages for words and phrases that break Fiverr's rules, highlights them inline, and suggests safer wording. It also has policy-safe message templates, user accounts (Google sign-in) and an admin panel.

## Current work
We are adding AI features. The full plan, with a task checklist, is in **`docs/ai-plan.md`**. Read it before starting any AI work. When a task is finished, tick its box in that file.

## Commands
- `npm run dev`: dev server at http://localhost:3000 (sign in at `/login`, admin at `/admin`)
- `npm run build`: production build. Must pass before you call a task done.
- `npm run lint`: ESLint. Must be clean.
- `npx tsc --noEmit`: type check. Must be clean.

There is no test framework. Verify changes by running the app (or a small script) and checking the result.

## Stack
- Next.js 15 (App Router, server actions), React 19, TypeScript, Tailwind CSS v4
- Drizzle ORM. Production DB is Supabase Postgres through node-postgres (`pg`, transaction pooler). Do not switch back to `postgres.js`: Supabase's pooler hangs on its pipelined queries. Without `DATABASE_URL`, embedded PGlite in `./.data/` (git-ignored) is used. No migration tool: tables are created by `SCHEMA_SQL` in `src/db/schema.ts` on startup, only when `SCHEMA_VERSION` (plus a hash of the SQL) differs from the one stored in `settings` (key `schemaVersion`); then it runs as one script in one round-trip. Keep the `pg` pool small (`max: 5`, serverless). Vercel runs in `icn1` (Seoul, next to the Supabase database; `vercel.json`).
- Accounts: Google sign-in through Supabase Auth (`src/lib/supabase/`, `/auth/callback`), optional email + password. The app keeps its own session: JWT (jose) in the httpOnly cookie `fmg_session`. The `users` table has `role` `admin` | `user`; the first account becomes admin.
- Validation with zod; passwords with bcryptjs.

## Map
| Path | What it is |
| --- | --- |
| `src/lib/rules.ts` | Built-in policy rules (regex, severity high/medium/low, category, reason, suggestion, optional `accept` check). The `split-word` rule catches restricted words broken up to dodge the filter ("Con-tact", "e-mail"). |
| `src/lib/analyzer.ts` | `analyzeMessage(text, customWords, config)`: finds issues and computes the risk score. Also handles custom rules from the DB (`PolicyConfig`). |
| `src/lib/writing.ts` | Grammar rules. Spelling runs in `src/workers/spell.worker.ts` (nspell, `public/dict`). |
| `src/lib/templates.ts` | Seed templates and categories, `{{placeholder}}` variables, `fillTemplate` |
| `src/lib/data.ts`, `src/lib/cache-tags.ts` | Server-only DB reads (settings, templates, policy config, dictionary), cached with `unstable_cache` and tagged (`site`, `templates`, `policy`, `dictionary`; the AI settings in `ai/config.ts` use `ai`). `getPublicData()` serves the public pages. |
| `src/db/schema.ts`, `src/db/index.ts` | Tables + `SCHEMA_SQL` + `SCHEMA_VERSION`; `getDb()` connects, runs the schema only when the version changed, and seeds an empty database |
| `src/lib/auth.ts` | `getCurrentUser()`, `requireUser()`, `requireAdmin()`, sessions, login throttling |
| `src/lib/session-token.ts`, `src/middleware.ts` | Session JWT; redirects signed-out visitors of `/admin` and `/account` to `/login`. The `fmg_signed_in=1` cookie (not httpOnly) is only a UI hint for the header, set and cleared with the session; never use it for access. |
| `src/components/SiteHeader.tsx`, `UserMenu.tsx`, `src/hooks/useMe.ts`, `src/app/api/me` | Static site header; the user menu (and the checker's "signed in") load in the browser from `GET /api/me` |
| `src/app/auth/actions.ts`, `src/app/login/`, `src/app/account/` | Sign-in (Google / password), sign-out, account page |
| `src/app/admin/actions.ts`, `src/app/admin/ai-actions.ts` | Admin server actions (each calls `requireAdmin()`, validates with zod, then `refreshSite(TAG.…)` with the cache tags of what it changed). `ai-actions.ts` has the AI ones (settings, test connection, log review, examples, template draft); `action-utils.ts` has their shared helpers. |
| `src/app/admin/(panel)/users/` | Admin: promote/demote and delete users |
| `src/app/admin/(panel)/…` | Admin pages. Shared UI lives in `src/components/admin/` (`styles.tsx` is server-safe; `ui.tsx` is `"use client"`) |
| `src/components/MessageChecker.tsx` | The main checker UI (client), with the "Polish with AI" button and panel. Other pages hand it a message through `HANDOFF_KEY` (`src/lib/handoff.ts`). |
| `src/hooks/useVersionHistory.ts`, `src/components/VersionHistory.tsx`, `src/lib/word-diff.ts` | Version history for the checker and reply editors (localStorage only): the hook (`save`, `reset`, `replaceTextareaValue` for native undo), the Versions panel, diff view and Undo bar, and the word diff. `src/lib/handoff.ts` has `handOff()` / `takeHandoff()`. |
| `src/app/api/analyze/route.ts` | Public JSON API for the analyzer |
| `src/lib/ai/` | AI (server-only): `config.ts` (env + `ai` settings, default style guide, `isAiAvailable()`), `provider.ts` (`generate()` for Gemini / OpenAI-compatible), `limits.ts` (daily limits via `ai_usage`), `prompts.ts` (prompt builders; the polish prompt is a copy of `docs/ai/system-prompt.md`), `examples.ts` (loads `data/ai/polish-examples.jsonl`, `pickExamples()` by word overlap), `run.ts` (`generateChecked()`: generate → parse → plain text → re-check → retry once, plus the routes' error responses), `buyer-warning.ts` (seller warning for a risky buyer message), `admin.ts` (admin log queries, stats, daily log cleanup), `training.ts` (approved examples as few-shot and training data, the JSONL export lines), `keys.ts` (users' own AI keys: AES-256-GCM, the only file that decrypts them; `resolveAi()` picks the user's key or the site key), `access.ts` (`withAi()`: runs a request with the right key, the daily limits or the own-key safety cap, and the fallback to the site key; `getAiUserStatus()` for the badges), `usage.ts` (token/request tracking: `ai_logs` usage columns, failed calls in `ai_errors`, the AI usage page queries; days in Pacific time like Google's quota). `constants.ts` is shared with the browser (limits, reply intents/tones/lengths). |
| `src/app/api/ai/status` | The signed-in user's AI status for the static checker ("Your key" / "Site AI · N left") |
| `src/app/account/AiKeyCard.tsx`, `src/app/account/ai-key-actions.ts` | "Your AI key" card on /account (#ai-key): test, save, model, switches, remove (requireUser + zod, ~10 tests a minute) |
| `src/app/api/ai/polish`, `src/app/api/ai/reply`, `src/app/api/ai/rate` | "Polish with AI" and reply assistant (sign-in required, re-checked with `analyzeMessage()`, logged to `ai_logs`), and 👍/👎 rating |
| `src/app/admin/(panel)/ai/` | Admin AI pages: settings (`/admin/ai`), usage (`/admin/ai/usage`: requests, tokens, free-tier limits, 429 count), log and review (`/admin/ai/logs`, `/admin/ai/logs/[id]`), examples (`/admin/ai/examples`), training file download (`/admin/ai/export`, a route handler) |
| `src/app/reply/`, `src/components/ReplyAssistant.tsx` | Reply assistant page. `src/components/AiShared.tsx` has the UI it shares with the checker (rating buttons, policy status line). |

## Rules
- Keep secrets server-side. API keys are read from env vars only in server code (`import "server-only"`), never sent to the browser or committed. `.env*` is git-ignored except `.env.example`; add every new env var there with a comment.
- Every admin mutation must call `requireAdmin()` and validate input with zod.
- Server components must not import helpers from `"use client"` files.
- Public pages (`/`, `/templates`, `/policy`) are static/ISR (`export const revalidate = 3600`): they read only cached data and never the user or cookies (the header gets the user from `/api/me`). After a change, admin actions call `refreshSite()` with the tags they changed. Pages that need the user (account, admin, login, reply) stay dynamic.
- **Bump `SCHEMA_VERSION` in `src/db/schema.ts` whenever `SCHEMA_SQL` changes**, so existing databases run the new SQL.
- New DB tables: add both the Drizzle table and the matching `CREATE TABLE IF NOT EXISTS` in `SCHEMA_SQL`, **and add the table name to the `ENABLE ROW LEVEL SECURITY` list** at the end of `SCHEMA_SQL` (otherwise Supabase's public key could read it). Never drop or rename existing columns, because live data exists.
- The checker runs fully in the browser. Anything that sends a user's message to a server or a third party (AI) must be an explicit user action and must say so in the UI.
- UI style: clean, modern, professional. Match the existing components: neutral greys, emerald accents, rounded cards, `max-w-7xl` layout, mobile-friendly.
- UI text: plain, short, friendly English. Templates, AI replies and AI-drafted templates greet with "Hi there,". "Polish with AI" keeps the user's own greeting and never adds one.
- Users' own AI keys are stored only encrypted (AES-256-GCM, AI_KEYS_SECRET), are never sent back to the browser, and never appear in logs, errors or exports. Only src/lib/ai/keys.ts may decrypt them.
- AI output is plain text: no markdown, no em dashes. The AI instruction files are in `docs/ai/` and the examples in `data/ai/`.
- Do not add a new dependency when a few lines of code will do; mention any new package in your summary.

## Done means
1. `npx tsc --noEmit`, `npm run lint` and `npm run build` all pass.
2. The feature was tried in the running app.
3. The task is ticked in `docs/ai-plan.md`.
4. A short summary of the changed files and how to test them.
