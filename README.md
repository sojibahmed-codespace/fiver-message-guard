# Fiverr Message Guard

A Next.js app that checks Fiverr inbox messages and deliveries for words and phrases that may break Fiverr's Terms of Service or Community Standards.

## What it detects

| Category | Examples | Severity |
|---|---|---|
| Off-platform payment | PayPal, Payoneer, crypto, bank transfer, "avoid Fiverr fees", "pay directly" | High |
| Personal contact details | emails (also `john (at) gmail (dot) com`), phone numbers, external links | High / Medium |
| Off-platform communication | WhatsApp, Telegram, Skype, Discord, "contact me on…", social handles | High / Medium |
| Review manipulation | "5 star review", "positive feedback", discount for a review, "change your review" | High |
| Account abuse | "second account", "don't tell Fiverr" | High |
| Prohibited services | "take my exam", fake followers or reviews, hacking, adult content | High |
| Abusive language | insults, profanity, threats, unsolicited "check my gig" spam | Medium / Low |
| Auto-filter trigger words | pay, money, email, review, outside, fees… | Low |

Brand names are also matched when obfuscated (`p a y p a l`, `p@ypal`, `what's app`).

## Message templates

30 ready-made, policy-safe messages for every stage of an order. Open them from the **Templates** button in the checker or the `/templates` page. Fill in the blanks (your name is remembered), then use or copy the message. Visitors can also save their own messages under **My templates**. Manage the shared templates in the admin panel.

## Admin panel

Anyone can sign in with Google at `/login` (Supabase Auth). **The first account ever created becomes the admin; everyone after that is a normal user.** Signed-in users can set an optional password on `/account`. Admins open the panel at `/admin`, where they can:

- add, edit, hide and delete templates (with a live policy check while you write)
- add, rename, reorder and delete template categories
- add your own blocked phrases and turn built-in policy rules on or off
- add words the spell checker should never flag
- change the site name and homepage text
- see all users, make a user an admin (or back to a normal user), and delete accounts

### Database

- **Local:** nothing to set up. Data is stored in `.data/` (embedded Postgres, git-ignored).
- **Production (Vercel etc.):** create a free Postgres database (for example Neon or Supabase) and set these environment variables:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | your Postgres connection string |
| `AUTH_SECRET` | a long random string: `openssl rand -base64 32` |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | your Supabase project, for Google sign-in (enable the Google provider in Supabase) |

Tables are created and filled with the default templates on first start. See `.env.example`.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000. The `/policy` page lists every rule.

## API

```bash
curl -X POST http://localhost:3000/api/analyze \
  -H 'content-type: application/json' \
  -d '{"messages":["Thanks!","Pay me on paypal"],"customWords":["urgent"]}'
```

You can also send `{ "message": "...", "split": true }` to split a pasted conversation on blank lines.

## Customize

Built-in rules live in `src/lib/rules.ts` (custom rules are added in the admin panel). Add patterns, change severity, or add new categories there. The scoring and highlighting logic is in `src/lib/analyzer.ts`.

> This is a heuristic checker and is not affiliated with Fiverr. It cannot guarantee how Fiverr will treat a message.
