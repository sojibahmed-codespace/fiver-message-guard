/**
 * Fiverr policy rule set.
 *
 * Derived from Fiverr's Terms of Service and Community Standards:
 *  - All communication and payment must stay on Fiverr (no off-platform
 *    payment, no sharing of personal contact details to move off-platform).
 *  - No review/feedback manipulation (incentivised, coerced or traded reviews).
 *  - No prohibited services (academic cheating, fake engagement, hacking, adult...).
 *  - No abusive, harassing or spammy messages.
 *  - Words Fiverr's automated inbox filter is known to flag for manual review.
 *
 * This is a heuristic checker. It cannot guarantee a message will (or will not)
 * be flagged by Fiverr — always read the official policy:
 * https://www.fiverr.com/legal-portal/legal-terms/terms-of-service
 */

export type Severity = "high" | "medium" | "low";

export type Category =
  | "payment"
  | "contact"
  | "offplatform"
  | "review"
  | "account"
  | "prohibited"
  | "abuse"
  | "trigger";

export interface Rule {
  id: string;
  category: Category;
  severity: Severity;
  label: string;
  patterns: RegExp[];
  reason: string;
  suggestion: string;
}

export const CATEGORY_INFO: Record<Category, { title: string; description: string }> = {
  payment: {
    title: "Off-platform payment",
    description:
      "Asking for or offering payment outside Fiverr (PayPal, bank transfer, crypto, etc.) is prohibited and can get the account permanently banned.",
  },
  contact: {
    title: "Personal contact details",
    description:
      "Sharing emails, phone numbers or links that move the conversation off Fiverr is not allowed (except where Fiverr explicitly permits it inside an active order).",
  },
  offplatform: {
    title: "Off-platform communication",
    description:
      "Inviting the other party to chat on WhatsApp, Telegram, Skype, Discord, etc. Fiverr requires communication to stay in the Fiverr inbox.",
  },
  review: {
    title: "Review manipulation",
    description:
      "Requesting positive reviews, offering something in exchange for a rating, or pressuring buyers to change/remove feedback.",
  },
  account: {
    title: "Account & platform abuse",
    description:
      "Multiple accounts, hiding activity from Fiverr, or circumventing Fiverr's systems.",
  },
  prohibited: {
    title: "Prohibited services",
    description:
      "Services Fiverr does not allow: academic cheating, fake engagement, hacking, adult content, etc.",
  },
  abuse: {
    title: "Abusive language",
    description: "Insults, profanity or harassment break Fiverr's Community Standards.",
  },
  trigger: {
    title: "Auto-filter trigger words",
    description:
      "Normal words that Fiverr's inbox filter often flags for review. Usually fine in context, but avoid them when a clearer wording exists.",
  },
};

/* ------------------------------------------------------------------ */
/* Pattern helpers                                                     */
/* ------------------------------------------------------------------ */

const LEET: Record<string, string> = {
  a: "[a@4]",
  e: "[e3]",
  i: "[i1!l|]",
  o: "[o0]",
  s: "[s$5]",
  t: "[t7]",
  l: "[l1|]",
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Builds a regex that also catches common obfuscation such as
 * "p a y p a l", "p.a.y.p.a.l", "p@yp@l", "what's app", "WhatsApp".
 */
const KEYWORDS = new WeakMap<RegExp, string[]>();

/** Human-readable keywords behind a pattern (for the policy page). */
export function patternKeywords(re: RegExp): string[] {
  const known = KEYWORDS.get(re);
  if (known) return known;
  const m = re.source.match(/^\\b\(\?:(.*)\)\\b$/);
  return m ? m[1].split("|").map((w) => w.replace(/\\s\+/g, " ").replace(/\\/g, "")) : [];
}

function fuzzy(...words: string[]): RegExp {
  const sep = "[\\s._\\-*'’]{0,2}";
  const parts = words.map((w) =>
    w
      .toLowerCase()
      .split("")
      .filter((c) => c !== " ")
      .map((c) => LEET[c] ?? esc(c))
      .join(sep),
  );
  const re = new RegExp(`(?<![a-z0-9])(?:${parts.join("|")})(?![a-z])`, "gi");
  KEYWORDS.set(re, words);
  return re;
}

/** Plain whole-word / phrase match (spaces allow any whitespace). */
function words(...list: string[]): RegExp {
  const parts = list.map((w) => esc(w).replace(/ /g, "\\s+"));
  return new RegExp(`\\b(?:${parts.join("|")})\\b`, "gi");
}

/* ------------------------------------------------------------------ */
/* Rules                                                               */
/* ------------------------------------------------------------------ */

export const RULES: Rule[] = [
  // ---------------- Payment ----------------
  {
    id: "payment-providers",
    category: "payment",
    severity: "high",
    label: "External payment service",
    patterns: [
      fuzzy("paypal", "payoneer", "venmo", "cashapp", "zelle", "skrill", "transferwise", "moneygram", "westernunion", "neteller", "alipay", "bkash", "paytm", "revolut", "remitly", "gpay", "googlepay", "applepay"),
      words("cash app", "western union", "wise transfer", "google pay", "apple pay", "stripe link", "stripe invoice"),
    ],
    reason: "Mentions a payment method outside Fiverr. All payments must go through Fiverr.",
    suggestion: "Send a Custom Offer or ask the buyer to add an Order Extra on Fiverr instead.",
  },
  {
    id: "payment-crypto",
    category: "payment",
    severity: "high",
    label: "Crypto / bank payment",
    patterns: [
      fuzzy("bitcoin", "ethereum", "binance", "crypto", "usdt", "tether"),
      words("btc", "eth", "bank transfer", "wire transfer", "bank account", "account number", "iban", "swift code", "routing number", "gift card", "gift cards", "wallet address"),
    ],
    reason: "Crypto or direct bank payment is off-platform payment.",
    suggestion: "Keep all payments within Fiverr orders, Custom Offers or tips.",
  },
  {
    id: "payment-direct",
    category: "payment",
    severity: "high",
    label: "Paying outside Fiverr",
    patterns: [
      /\b(?:pay|paid|payment|send(?:ing)?\s+(?:the\s+)?money|transfer)\b[^.!?\n]{0,30}\b(?:directly|outside|off[-\s]?(?:fiverr|platform|site)|without\s+fiverr|privately|personally)\b/gi,
      /\b(?:avoid|skip|save|bypass|no)\s+(?:the\s+)?(?:fiverr(?:'s)?\s+)?(?:fees?|commission|cut|charges?)\b/gi,
      /\bfiverr(?:'s)?\s+(?:fees?|commission|cut|charges?)\b/gi,
      words("direct payment", "direct deal", "outside of fiverr", "outside fiverr", "off fiverr", "off platform", "invoice you directly", "cheaper outside", "work directly", "deal directly"),
    ],
    reason: "Suggests moving payment or the deal off Fiverr (fee avoidance).",
    suggestion: "Never mention fees or direct deals. Offer a discounted Custom Offer on Fiverr instead.",
  },

  // ---------------- Contact details ----------------
  {
    id: "contact-email",
    category: "contact",
    severity: "high",
    label: "Email address",
    patterns: [
      /[a-z0-9._%+\-]+\s*(?:@|\(at\)|\[at\]|\s+at\s+the\s+rate\s+)\s*[a-z0-9.\-]+\s*(?:\.|\(dot\)|\[dot\]|\s+dot\s+)\s*[a-z]{2,}/gi,
      fuzzy("gmail", "hotmail", "yahoo", "outlook", "protonmail", "icloud"),
      words("my email", "your email", "email me", "e-mail me", "mail me", "email address", "at the rate"),
      /[(\[]\s*at\s*[)\]]/gi,
    ],
    reason: "Shares or asks for an email address, which moves communication off Fiverr.",
    suggestion: "Keep the conversation in the Fiverr inbox. Use Fiverr's file sharing for attachments.",
  },
  {
    id: "contact-phone",
    category: "contact",
    severity: "high",
    label: "Phone number",
    patterns: [
      /(?<![\w$€£.,])\+?\d(?:[\s\-().]*\d){8,14}(?![\w%])/g,
      words("my number", "your number", "phone number", "mobile number", "cell number", "call me", "text me", "sms me", "ring me", "give me a call"),
    ],
    reason: "Shares or asks for a phone number / phone contact.",
    suggestion: "Use Fiverr's built-in calls (Zoom integration / Fiverr call scheduling) if a call is needed.",
  },
  {
    id: "contact-link",
    category: "contact",
    severity: "medium",
    label: "External link / website",
    patterns: [
      /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi,
      /\b[a-z0-9\-]{2,}\s*(?:\.|\(dot\)|\s+dot\s+)\s*(?:com|net|org|io|co|me|info|biz|xyz|app|dev)\b(?!\.\w)/gi,
      words("dot com", "dotcom"),
    ],
    reason: "External links can be flagged, especially to personal sites, social profiles or payment pages.",
    suggestion: "Share work samples via Fiverr attachments or your Fiverr portfolio. Links to the buyer's own site/assets are usually fine.",
  },

  // ---------------- Off-platform communication ----------------
  {
    id: "offplatform-apps",
    category: "offplatform",
    severity: "high",
    label: "External messaging app",
    patterns: [
      fuzzy("whatsapp", "telegram", "skype", "wechat", "viber", "discord", "signal app", "imessage", "messenger", "kakaotalk", "slack"),
      words("whats app", "wa.me", "t.me", "line app", "fb messenger"),
    ],
    reason: "Invites the other party to communicate on another platform.",
    suggestion: "Say “Let’s continue discussing here on Fiverr.”",
  },
  {
    id: "offplatform-social",
    category: "offplatform",
    severity: "medium",
    label: "Social media handle",
    patterns: [
      fuzzy("facebook", "instagram", "linkedin", "tiktok", "snapchat"),
      words("twitter dm", "my insta", "my ig", "my fb", "my profile on", "follow me on"),
      /(?<![\w.@])@[a-z0-9_.]{3,}(?![\w@.])/gi,
    ],
    reason: "Sharing social media profiles/handles can be used to move contact off Fiverr.",
    suggestion: "Only mention social platforms when it's the subject of the work (e.g. a social media marketing gig).",
  },
  {
    id: "offplatform-meet",
    category: "offplatform",
    severity: "medium",
    label: "External meeting tool",
    patterns: [words("google meet", "meet.google", "zoom link", "teams link", "microsoft teams", "anydesk", "teamviewer")],
    reason: "Meetings should use Fiverr's built-in call feature where possible.",
    suggestion: "Schedule a call using Fiverr's integrated Zoom call option.",
  },
  {
    id: "offplatform-phrases",
    category: "offplatform",
    severity: "high",
    label: "Move conversation off Fiverr",
    patterns: [
      /\b(?:contact|reach|message|ping|add|dm|text|find)\s+me\s+(?:on|at|via|through|in)\b/gi,
      /\b(?:talk|chat|discuss|continue|communicate)\s+(?:on|via|over|through)\s+(?!fiverr\b)(?:another|other|a\s+different|whats|tele|skype|email|phone)/gi,
      words("outside this platform", "outside the platform", "dm me", "inbox me there", "let's talk privately", "contact me directly"),
    ],
    reason: "Asks to continue the conversation outside Fiverr.",
    suggestion: "Keep all communication in the Fiverr inbox or order page.",
  },

  // ---------------- Reviews ----------------
  {
    id: "review-request",
    category: "review",
    severity: "high",
    label: "Requesting a specific rating",
    patterns: [
      /\b(?:5|five)[\s\-]*(?:star|⭐|\*)s?(?:\s+(?:review|rating|feedback)s?)?\b/gi,
      /\b(?:positive|good|great|best|excellent|nice|high|perfect)\s+(?:review|feedback|rating)s?\b/gi,
      /\b(?:leave|give|drop|write)\s+(?:me\s+)?(?:a\s+)?(?:positive|good|great|5|five)\b/gi,
      words("rate me", "rate us", "rate my work", "full rating", "full stars", "review for review", "review exchange", "fake review"),
    ],
    reason: "Asking for a specific/positive rating is review manipulation.",
    suggestion: "It's OK to neutrally ask: “If you have a moment, I'd appreciate your honest feedback.”",
  },
  {
    id: "review-incentive",
    category: "review",
    severity: "high",
    label: "Incentive or pressure for a review",
    patterns: [
      // Highlight only the incentive word, when a review is mentioned in the same sentence.
      /\b(?:discount|refund|bonus|free|extra|gift|money|tip|cashback)\b(?=[^.!?\n]{0,40}\b(?:review|feedback|rating|stars?)\b)/gi,
      /(?<=\b(?:review|feedback|rating|stars?)\b[^.!?\n]{0,40})\b(?:discount|refund|bonus|free|extra|gift|cashback)\b/gi,
      /\b(?:change|update|edit|remove|delete|withdraw|modify|improve)\s+(?:your|the|this|that)\s+(?:review|feedback|rating)\b/gi,
      words("cancel and reorder", "cancel and re-order"),
    ],
    reason: "Offering something for a review, or pressuring a buyer to change/remove one, violates Fiverr's review policy.",
    suggestion: "Never link rewards or refunds to reviews. Resolve issues first; feedback must be voluntary.",
  },

  // ---------------- Account abuse ----------------
  {
    id: "account-abuse",
    category: "account",
    severity: "high",
    label: "Account / platform circumvention",
    patterns: [
      words("another account", "second account", "my other account", "new account", "friend's account", "buy my account", "sell my account", "account for sale", "rent account"),
      words("don't tell fiverr", "dont tell fiverr", "fiverr won't know", "fiverr wont know", "fiverr can't see", "fiverr cant see", "fiverr will not know", "fiverr bot", "bypass fiverr", "fiverr filter", "avoid fiverr"),
    ],
    reason: "Using multiple accounts or hiding activity from Fiverr breaks the Terms of Service.",
    suggestion: "Use a single account and keep all activity transparent on Fiverr.",
  },

  // ---------------- Prohibited services ----------------
  {
    id: "prohibited-academic",
    category: "prohibited",
    severity: "high",
    label: "Academic dishonesty",
    patterns: [
      words("take my exam", "do my exam", "take my test", "do my test", "take my class", "take my online class", "do my homework", "write my essay", "write my thesis", "write my dissertation", "do my assignment", "quiz for me", "exam for me", "proctored exam"),
    ],
    reason: "Fiverr prohibits completing academic work to be submitted as the student's own.",
    suggestion: "Offer tutoring, proofreading or guidance instead of completing graded work.",
  },
  {
    id: "prohibited-engagement",
    category: "prohibited",
    severity: "high",
    label: "Fake engagement / traffic",
    patterns: [
      /\b(?:buy|sell|get|cheap|real|fake)\s+(?:\d+k?\s+)?(?:followers|likes|subscribers|views|upvotes|reviews)\b/gi,
      words("bot traffic", "fake traffic", "fake accounts", "click farm", "fake followers", "fake likes", "fake reviews", "google reviews for sale", "trustpilot reviews"),
    ],
    reason: "Artificial engagement and fake reviews are prohibited services.",
    suggestion: "Offer organic growth / marketing services instead.",
  },
  {
    id: "prohibited-other",
    category: "prohibited",
    severity: "high",
    label: "Other prohibited services",
    patterns: [
      words("hack account", "hack instagram", "hack facebook", "hack whatsapp", "recover hacked", "password crack", "crack software", "cracked software", "keygen", "ddos", "phishing", "carding", "spyware", "fake id", "fake document", "fake passport", "fake diploma", "fake certificate", "nsfw", "porn", "onlyfans", "escort", "nude", "nudes"),
    ],
    reason: "Hacking, illegal, deceptive or adult services are not allowed on Fiverr.",
    suggestion: "Decline politely; such requests can be reported to Fiverr Trust & Safety.",
  },

  // ---------------- Abuse ----------------
  {
    id: "abuse-language",
    category: "abuse",
    severity: "medium",
    label: "Insult / profanity",
    patterns: [
      fuzzy("fuck", "fucking", "shit", "bitch", "bastard", "asshole", "motherfucker", "dickhead"),
      words("idiot", "stupid", "moron", "dumb", "retard", "loser", "useless", "scammer", "fraud", "go to hell", "shut up", "wtf", "stfu"),
    ],
    reason: "Rude or abusive language violates Fiverr's Community Standards and can lead to warnings.",
    suggestion: "Stay professional. If there's a dispute, use Fiverr's Resolution Center or contact Customer Support.",
  },
  {
    id: "abuse-threat",
    category: "abuse",
    severity: "medium",
    label: "Threat / pressure",
    patterns: [
      words("or else", "i will report you", "i'll report you", "i will ruin", "i'll ruin", "bad review if", "negative review if", "i will leave a bad", "i'll leave a bad", "i will chargeback", "chargeback"),
    ],
    reason: "Threats or coercion (including review threats) are against Fiverr's policies.",
    suggestion: "Raise issues calmly and use the Resolution Center for disputes.",
  },
  {
    id: "spam-unsolicited",
    category: "abuse",
    severity: "low",
    label: "Unsolicited promotion (spam)",
    patterns: [
      words("check my gig", "check out my gig", "visit my gig", "see my gig", "order my gig", "hire me", "i can do this for cheaper", "check my profile", "visit my profile"),
    ],
    reason: "Sending unsolicited promotional messages is considered spam on Fiverr.",
    suggestion: "Only message buyers who contacted you first, or reply to Buyer Requests/Briefs.",
  },

  // ---------------- Auto-filter triggers ----------------
  {
    id: "trigger-words",
    category: "trigger",
    severity: "low",
    label: "Commonly auto-flagged word",
    patterns: [
      words("pay", "paid", "payment", "payments", "money", "cash", "email", "e-mail", "mail", "contact", "phone", "number", "review", "reviews", "rating", "ratings", "feedback", "outside", "directly", "fee", "fees", "commission", "account", "transfer", "deposit", "advance", "upfront"),
    ],
    reason: "Fiverr's inbox filter often flags these words for manual review, especially in first messages.",
    suggestion: "Usually fine in context. Prefer Fiverr terms: “order”, “Custom Offer”, “milestone”, “budget”, “message here”.",
  },
];

export const SEVERITY_WEIGHT: Record<Severity, number> = { high: 40, medium: 15, low: 3 };
export const SEVERITY_RANK: Record<Severity, number> = { high: 3, medium: 2, low: 1 };
