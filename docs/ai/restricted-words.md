# Restricted words (owner's list)

The owner's list of words to avoid in Fiverr messages, compared with our built-in rules in `src/lib/rules.ts`.

## Already caught by our rules
contact, direct payment, Discord, email, feedback, Gmail, Hotmail, money, money-back guarantee, nudes, Outlook, outside, paid review, pay, payment, Payoneer, PayPal, phone, review, reviews, Skype, star rating, Telegram, WhatsApp, Yahoo, Zelle

## Not caught yet: to add as built-in rules
| Words | Suggested category | Severity |
| --- | --- | --- |
| Zoom, call (as in "call me", "a quick call", "video call"), social media (when asking to connect there) | off-platform contact | medium |
| bank (bank transfer / account / details) | payment | medium |
| price | trigger word (auto-filter) | low |
| 100% satisfaction, 100% guaranteed to make you go viral, best work guaranteed, guaranteed results | misleading promises / guarantees | medium |
| spam | trigger word (auto-filter) | low |
| adult, obscene, pornographic, violent, illegal, fraudulent, deceptive, fake celebrities, regulated goods, academic works, copyright infringement, trademark infringement | prohibited content / services | medium (high where a clear request) |

Match whole words only, case-insensitive, so normal words like "recall" or "spammy" aren't flagged. Match "call" only in contact phrases, not "so-called" or "call to action".

## Natural alternatives (for suggestions and the AI)
| Avoid | Use instead |
| --- | --- |
| feedback | thoughts, suggestions, input |
| review | take a look, check |
| contact me | send me a message here |
| call me / a call | let's discuss it here in the Fiverr inbox |
| email | message here |
| payment / pay / price | order, the offer, the fee (only when needed) |
| money | budget, amount |
| outside | elsewhere (or rewrite the sentence) |
| social media | social platforms |

Never use tricks like "e-mail", "ph0ne" or added spaces or symbols. Fiverr's filter treats them as attempts to hide the word, which makes things worse.
