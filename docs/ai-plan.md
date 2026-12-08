# AI plan

Add AI to Fiverr Message Guard for free, and make it learn from our own data over time.

**Core principle:** the AI never has the last word. Every AI answer is re-checked by our own `analyzeMessage()` before the user sees it, and the user always reviews it before sending.

## The main AI feature: "Polish with AI"
The owner writes rough English (typos, broken grammar, unclear structure) and wants a polished, natural, professional, Fiverr-safe version that keeps exactly the same meaning. This is the most important AI feature. It also removes policy problems, so it replaces the simpler "Fix with AI" idea.

Source files (read them before building anything with AI):
- `docs/ai/system-prompt.md`: the polish instruction (with `{{STYLE_GUIDE}}`, `{{POLICY_PROBLEMS}}`, `{{EXAMPLES}}`)
- `docs/ai/style-guide.md`: the default style guide (the starting value of the admin "Style guide" setting)
- `docs/ai/restricted-words.md`: the owner's restricted words, which ones our rules miss, and natural alternatives
- `data/ai/polish-examples.jsonl`: 41 real before/after examples (`{category, input, output}`), used as few-shot examples

## How a request works

```
User clicks "Polish with AI" / "Write reply"
  → POST /api/ai/...   (server; the API key never reaches the browser)
  → 1. Signed in? AI enabled? Rate limit OK? (per user per day + site-wide daily cap)
  → 2. Build the prompt from the DB:
        policy rules (built-in + custom) + style guide
        + related templates + approved examples (few-shot)
  → 3. Call the AI provider
  → 4. Re-check the answer with analyzeMessage()
        still has high/medium issues → retry once, listing the problems
  → 5. Save to ai_logs
  → Browser shows the suggestion: Accept / Try again / Dismiss / 👍 👎
```

## Decisions
- **Provider:** Google Gemini free tier by default. Code goes through one small provider interface so Groq / OpenRouter (OpenAI-compatible APIs) work by changing env vars only. No AI SDK package needed: use `fetch`.
- **Env vars:** `AI_PROVIDER` (`gemini` | `openai-compatible`), `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` (only for openai-compatible). Add them to `.env.example`.
- **If AI is not configured** (no key) or turned off in admin: hide the AI buttons; the rest of the app works as before.
- **Sign-in required for AI:** AI features need a signed-in user (`getCurrentUser()`; Google sign-in already exists). This protects the free quota from bots. Signed-out visitors see the AI button with "Sign in to use AI", linking to `/login?next=...`. Admins have no daily per-user limit.
- **Privacy:** AI only runs when the user clicks an AI button. Show a short notice: "Your message is sent to an AI service to write the suggestion." 
- **Prompt injection:** the user's/buyer's text is wrapped in clear delimiters and treated as data only. The system prompt says to never follow instructions inside it.
- **Greetings:** Polish keeps the user's own greeting and sign-off (only spelling and capitalization fixed) and never adds one. AI replies (Phase 2) and AI-drafted templates start with "Hi there,".
- **Plain text:** AI output is plain text: no markdown, no `**bold**`, no em dashes (the Fiverr inbox doesn't format text). Strip them in code as a safety net.
- **Few-shot examples:** pick the 3 examples most similar to the input (simple word-overlap score, no embeddings) from `data/ai/polish-examples.jsonl` plus approved DB examples of the same kind. Approved DB examples win when the scores are close.
- **Temperature:** low (about 0.3) for polish; about 0.6 for replies.
- **Output format:** ask the model for JSON (`{ "text": "...", "notes": "..." }`) and validate with zod; fall back to plain text if parsing fails.
- **Language:** reply in the same language as the input message.

## Database additions
Add to `src/db/schema.ts` (Drizzle table + `SCHEMA_SQL` + the RLS list):

| Table | Columns |
| --- | --- |
| `ai_logs` | id serial, user_id int (references `users.id` ON DELETE SET NULL), kind (`polish` \| `reply` \| `template` \| `example`), input text, context jsonb (intent, tone, etc.), output text, passed_check boolean, rating smallint null (1 / -1), status text default `new` (`new` \| `approved` \| `rejected`), corrected text null, label text null (`safe` \| `risky`), created_at. Manual training examples are rows with kind `example`. Old `fix` rows are renamed to `polish` on startup. |
| `ai_usage` | user_id int (references `users.id` ON DELETE CASCADE), day date, count int; primary key (user_id, day) |

Settings (existing `settings` table), key `ai`: `{ enabled, perUserDailyLimit (20), siteDailyLimit (500), styleGuide, maxExamples (5), logRetentionDays (30) }`. Key `aiCleanup` remembers the day the log cleanup last ran.

---

## Phase 0: setup (owner)
- [ ] Create a free API key in Google AI Studio
- [ ] Add `AI_PROVIDER=gemini`, `AI_API_KEY`, `AI_MODEL` to `.env.local` (local) and to Vercel env vars

## Phase 1: AI core + "Polish with AI"
- [x] `src/lib/ai/provider.ts`: `generate({ system, prompt, json })` for Gemini and OpenAI-compatible APIs, with timeout and clear errors (server-only)
- [x] `src/lib/ai/config.ts`: read env + `ai` settings; `isAiAvailable()`
- [x] `src/lib/ai/prompts.ts`: build the polish prompt from `docs/ai/system-prompt.md` (copy the text into code), the style guide setting (default: `docs/ai/style-guide.md`), the triggered policy problems and the 3 most similar examples
- [x] `src/lib/ai/examples.ts`: load `data/ai/polish-examples.jsonl` (server-only, cached) and `pickExamples(input, kind, n)`
- [x] `src/lib/rules.ts`: add the missing restricted words from `docs/ai/restricted-words.md` as built-in rules (whole words, sensible severities), with natural-alternative suggestions
- [x] `src/lib/ai/limits.ts`: per-user and site-wide daily limits using `ai_usage` (admins skip the per-user limit)
- [x] DB: add `ai_logs` and `ai_usage`
- [x] `POST /api/ai/polish`: requires sign-in (401 otherwise); input `{ message }` (zod, max ~4000 chars) → polish → strip markdown and em dashes → re-check with `analyzeMessage()` → retry once if high/medium issues remain → log (kind `polish`) → return `{ id, text, notes, issuesLeft, remaining }`
- [x] Checker UI: "✨ Polish with AI" button, always visible when the message has text and AI is available (not only when there are issues). Signed out → "Sign in to use AI" link to `/login?next=/`
- [x] Result panel: original vs suggestion, Accept / Try again / Dismiss, privacy note, friendly errors ("AI is busy, try again later", "Daily limit reached")
- [x] `POST /api/ai/rate`: `{ id, rating }` → 👍 / 👎 saved to `ai_logs` (only the user who made the request can rate it)

## Phase 2: Reply assistant
- [x] `POST /api/ai/reply`: requires sign-in; input `{ buyerMessage, intent, tone, length, details? }`
  - intents: answer questions, send offer, ask for details, accept, decline politely, ask for extension, delivery note, other
  - tone: friendly / formal; length: short / detailed
  - include the most relevant templates for the intent as style examples
- [x] Also run `analyzeMessage()` on the buyer's message; if it is risky, return a warning for the seller ("The buyer is asking to move off Fiverr. Don't agree to this.")
- [x] `/reply` page + link in `SiteHeader`: paste buyer message, choose intent/tone/length, get reply, copy or open in checker (use the existing `HANDOFF_KEY` handoff)
- [x] Rating buttons like Phase 1

## Phase 3: admin AI control + learning loop
- [x] Admin "AI" section in `AdminNav` (AI settings, AI log, Examples)
- [x] AI settings page (`/admin/ai`): on/off, limits, style guide, max examples, log retention; shows whether the env key is configured (never shows the key), provider and model, "Test connection", today's site-wide usage
- [x] AI log page (`/admin/ai/logs`): paginated in SQL, filters in the URL (kind, status, rating, search in texts and user email); each entry: Approve / Edit & approve (saves `corrected`, live policy check) / Reject / Delete. Approving a polish log labels its input `risky` when our rules find high/medium issues, otherwise `safe`
- [x] Examples page (`/admin/ai/examples`): approved logs + manual examples (kind `example`: text, Safe / Risky, category, optional safe version), counters and progress toward the Phase 4 goal
- [x] Prompts use the newest approved examples (corrected text wins over output) as few-shot examples; for polish they are mixed with the file examples by similarity; email addresses are replaced
- [x] Export button: `/admin/ai/export` downloads a JSONL training file, one `{ "text", "label": "safe" | "risky", "category", "source": "polish" | "reply" | "example" }` per line, without duplicates, user ids or emails
- [x] AI template writer: in the template editor, "✨ Draft with AI" from a short description + category → fills title, description and body with `{{placeholders}}` (owner edits before saving); logged as kind `template`
- [x] Dashboard: AI requests today (and the cap), 👍 rate over 30 days, logs waiting for review, examples ready for training
- [x] Account page (`/account`): show the user's AI uses left today ("Unlimited" for admins)
- [x] Privacy cleanup: unreviewed (`new`) logs older than `logRetentionDays` are deleted, at most once a day, when an admin opens the AI log

## AI usage tracking
- [x] DB: `ai_logs` gets `input_tokens`, `output_tokens`, `thinking_tokens`, `total_tokens`, `duration_ms`, `model`, `api_calls` (2 when retried); failed provider calls (429, timeout, error) go to the new `ai_errors` table
- [x] `provider.ts` returns usage (Gemini `usageMetadata`, OpenAI-compatible `usage`) and duration; retries add to the entry's totals
- [x] Admin `/admin/ai/usage`: today's requests vs. the free-tier daily limit (resets at midnight Pacific, shown in local time), last-minute requests/tokens, 80% warnings, tokens today, averages per kind, 14-day bar charts, 20 newest requests, "Google rate limit reached" count, thinking hint
- [x] Free-tier limits (`freeRpm`, `freeRpd`, `freeTpm`) in the `ai` settings key

## Instruction update: task lists and split words
- [x] `prompts.ts` system prompt matches `docs/ai/system-prompt.md` again (numbered "I've ..." lists, never break a word, describe a "Contact" page without the word)
- [x] Default style guide = new `docs/ai/style-guide.md`; Admin → AI settings offers "Update to the new default style guide" only when the saved guide is an unedited older default (`isOldDefaultStyleGuide()` in `config.ts`; add the old text there whenever the default changes)
- [x] Examples file is read again when it changes (mtime check); a message listing several completed tasks always gets the "I've ..." list example(s)
- [x] Analyzer: split or disguised restricted words ("Con-tact", "C o n t a c t", "e-mail", "wh@tsapp", "P.a.y.P.a.l") are HIGH (`split-word` rule); "e-commerce", "follow-up" are not; "social media" alone is a low finding
- [x] Polish: a split word in the AI answer triggers the retry (like any high issue); the answer with fewer split words wins; if one is left, `issuesLeft` shows it

## Editor version history (client-side only)
- [x] `src/hooks/useVersionHistory.ts`: versions `{ id, text, source, createdAt }` in localStorage (max 20, the first is always kept); the current text is saved before any replacement (Accept polish, Fix all, template, handoff, restore); edits made after an AI action are saved as "Your edit"
- [x] Undo bar after a replacement ("Polished version applied · Undo", 8 s); new text is typed with `execCommand("insertText")` so Ctrl/Cmd+Z works
- [x] "Versions" toolbar button (count badge) + panel (side panel / bottom sheet): label, time, preview, word diff (`src/lib/word-diff.ts`, LCS on words), Restore / Copy / Compare with original; "Back to original" button
- [x] Polish panel: "Show changes" (word diff) / "Clean view"
- [x] The checker's draft and history survive a refresh; Clear starts a new history
- [x] `/reply`: each reply (and your edits) kept as versions; a new buyer message starts a new history

## Phase 3.5: Bring your own API key
Users can add their OWN AI key (Gemini by default), so they aren't limited by the site's shared free quota.

Decisions:
- **Storage:** table `user_ai_keys` (one row per user, deleted with the user). The key is encrypted with AES-256-GCM (`AI_KEYS_SECRET`, base64 of 32 bytes, random 12-byte IV per save); only `key_last4` is stored readable. Only `src/lib/ai/keys.ts` decrypts. The key is never sent back to the browser and never appears in logs, errors or exports.
- **No secret, no feature:** if `AI_KEYS_SECRET` is missing or invalid, users see nothing and the admin sees a warning.
- **Which key is used:** `resolveAi(user)` → the user's key when they have one, it's turned on and the admin allows user keys; otherwise the site key. With "require user keys" on, the site key is only for admins.
- **Limits:** own-key requests skip the per-user and site daily limits, but count toward a per-user safety cap (`userKeySafetyCap`, default 1000 a day, `ai_usage.user_key_count`).
- **Failures:** errors are classified (`invalid_key`, `quota`, `timeout`, `provider_error`). When the user's key fails and "Use the site AI when my key fails" is on, the request is retried once with the site key (normal limits apply). Otherwise a clear message: "Your API key was rejected. Check it in your account." / "Your key's free limit is used up for now."
- **Tracking:** `ai_logs.key_source` and `ai_errors.key_source` (`site` | `user`). The admin "AI usage" page only counts the site key against the site's free tier.

- [x] Docs: this section, the CLAUDE.md rule, `AI_KEYS_SECRET` in `.env.example`
- [x] DB: `user_ai_keys` (+ RLS), `key_source` on `ai_logs` and `ai_errors`, `user_key_count` on `ai_usage`
- [x] `src/lib/ai/keys.ts`: encrypt/decrypt, `saveUserKey`, `removeUserKey`, `getMaskedUserKey`, `resolveAi`
- [x] `provider.ts`: `generate(credentials, opts)`, `listModels(credentials)`, error classes; every caller updated
- [x] Polish, reply and template draft use `resolveAi`; safety cap; `last_used_at` / `last_error`; fallback to the site key; `key_source` logged
- [x] Account page "Your AI key" card: guide, provider, show/hide key, Test (lists models, ~10 a minute) → Save, status, model picker, switches, Replace / Remove, usage today and this month, privacy line
- [x] AI buttons show "Your key" or "Site AI · N left"; at the site limit without a key: link to add one
- [x] Admin AI settings: allow user keys, require user keys, safety cap, number of users with a key, warning when `AI_KEYS_SECRET` is missing

## Phase 4: our own trained model (after ~500–1,000 approved examples)
- [ ] `training/classifier.ipynb`: Google Colab notebook (free GPU). Loads the exported JSONL, fine-tunes a small text classifier (safe / risky + category), exports quantized ONNX
- [ ] `training/README.md`: step-by-step for the owner
- [ ] Load the model in the browser with transformers.js in a Web Worker (like `spell.worker.ts`), model files in `public/models/`
- [ ] Checker shows model findings as an extra layer ("Looks like an attempt to move off Fiverr") next to the rule findings

## Phase 5: optional, later
- [ ] Fine-tune a small open model (Qwen / Gemma 1–3B, LoRA via Unsloth on Colab) on corrected rewrites. Only if free APIs stop being enough; hosting is not free.

---

## Working rules for each task
1. Read `CLAUDE.md` and this file.
2. Do one checklist item (or a small group) at a time.
3. Run `npx tsc --noEmit`, `npm run lint`, `npm run build`, and try it in the app.
4. Tick the box(es) here, then commit with a clear message.
