# AI plan

Add AI to Fiverr Message Guard for free, and make it learn from our own data over time.

**Core principle:** the AI never has the last word. Every AI answer is re-checked by our own `analyzeMessage()` before the user sees it, and the user always reviews it before sending.

## How a request works

```
User clicks "Fix with AI" / "Write reply"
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
- **Output format:** ask the model for JSON (`{ "text": "...", "notes": "..." }`) and validate with zod; fall back to plain text if parsing fails.
- **Language:** reply in the same language as the input message.

## Database additions
Add to `src/db/schema.ts` (Drizzle table + `SCHEMA_SQL` + the RLS list):

| Table | Columns |
| --- | --- |
| `ai_logs` | id serial, user_id int (references `users.id` ON DELETE SET NULL), kind (`fix` \| `reply` \| `template` \| `example`), input text, context jsonb (intent, tone, etc.), output text, passed_check boolean, rating smallint null (1 / -1), status text default `new` (`new` \| `approved` \| `rejected`), corrected text null, label text null (`safe` \| `risky`), created_at. Manual training examples are rows with kind `example`. |
| `ai_usage` | user_id int (references `users.id` ON DELETE CASCADE), day date, count int; primary key (user_id, day) |

Settings (existing `settings` table), key `ai`: `{ enabled, perUserDailyLimit (20), siteDailyLimit (500), styleGuide, maxExamples (5), logRetentionDays (30) }`. Key `aiCleanup` remembers the day the log cleanup last ran.

---

## Phase 0: setup (owner)
- [ ] Create a free API key in Google AI Studio
- [ ] Add `AI_PROVIDER=gemini`, `AI_API_KEY`, `AI_MODEL` to `.env.local` (local) and to Vercel env vars

## Phase 1: AI core + "Fix with AI"
- [x] `src/lib/ai/provider.ts`: `generate({ system, prompt, json })` for Gemini and OpenAI-compatible APIs, with timeout and clear errors (server-only)
- [x] `src/lib/ai/config.ts`: read env + `ai` settings; `isAiAvailable()`
- [x] `src/lib/ai/prompts.ts`: build the system prompt from rules, custom rules, style guide, approved examples
- [x] `src/lib/ai/limits.ts`: per-user and site-wide daily limits using `ai_usage` (admins skip the per-user limit)
- [x] DB: add `ai_logs` and `ai_usage`
- [x] `POST /api/ai/fix`: requires sign-in (401 otherwise); input `{ message }` (zod, max ~4000 chars) → rewrite → re-check with `analyzeMessage()` → retry once if needed → log → return `{ id, text, issuesLeft }`
- [x] Checker UI: "✨ Fix with AI" button next to "Fix all" (only when there are issues and AI is available). Signed out → "Sign in to use AI" link to `/login?next=/`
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
- [x] AI log page (`/admin/ai/logs`): paginated in SQL, filters in the URL (kind, status, rating, search in texts and user email); each entry: Approve / Edit & approve (saves `corrected`, live policy check) / Reject / Delete. Approving a fix log labels it `risky`
- [x] Examples page (`/admin/ai/examples`): approved logs + manual examples (kind `example`: text, Safe / Risky, category, optional safe version), counters and progress toward the Phase 4 goal
- [x] Prompts use the newest approved examples of the same kind that pass the policy check (corrected text wins over output), up to `maxExamples`, shortest first; email addresses are replaced
- [x] Export button: `/admin/ai/export` downloads a JSONL training file, one `{ "text", "label": "safe" | "risky", "category", "source": "fix" | "reply" | "example" }` per line, without duplicates, user ids or emails
- [x] AI template writer: in the template editor, "✨ Draft with AI" from a short description + category → fills title, description and body with `{{placeholders}}` (owner edits before saving); logged as kind `template`
- [x] Dashboard: AI requests today (and the cap), 👍 rate over 30 days, logs waiting for review, examples ready for training
- [x] Account page (`/account`): show the user's AI uses left today ("Unlimited" for admins)
- [x] Privacy cleanup: unreviewed (`new`) logs older than `logRetentionDays` are deleted, at most once a day, when an admin opens the AI log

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
