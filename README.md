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

17 ready-made, policy-safe messages for every stage of an order (first contact, in progress, delivery, revisions, feedback, difficult situations). Open them from the **Templates** button in the checker or the `/templates` page. Fill in the blanks (your name is remembered), then use or copy the message. You can also save your own messages under **My templates**. Edit or add templates in `src/lib/templates.ts`.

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

All rules live in `src/lib/rules.ts`. Add patterns, change severity, or add new categories there. The scoring and highlighting logic is in `src/lib/analyzer.ts`.

> This is a heuristic checker and is not affiliated with Fiverr. It cannot guarantee how Fiverr will treat a message.
