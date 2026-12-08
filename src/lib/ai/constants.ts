/** Shared by the AI API routes and the browser (no secrets here). */

/** Longest message "Polish with AI" and the reply assistant accept, in characters. */
export const AI_MAX_MESSAGE = 4000;

/** Longest "Anything to include?" text for the reply assistant, in characters. */
export const AI_MAX_DETAILS = 1000;

/** Allowed values in the admin's AI settings form. */
export const AI_SETTINGS_LIMITS = {
  perUserDailyLimit: { min: 1, max: 200 },
  siteDailyLimit: { min: 1, max: 10_000 },
  maxExamples: { min: 0, max: 10 },
  styleGuide: { max: 2000 },
  logRetentionDays: { min: 7, max: 365 },
  freeRpm: { min: 1, max: 100_000 },
  freeRpd: { min: 1, max: 10_000_000 },
  freeTpm: { min: 1, max: 100_000_000 },
  userKeySafetyCap: { min: 1, max: 100_000 },
} as const;

/** A user's own AI key: 20–200 characters, no spaces. */
export const USER_KEY_LENGTH = { min: 20, max: 200 } as const;

/** Where the account page's "Your AI key" card is. */
export const AI_KEY_ANCHOR = "/account#ai-key";

/** What the seller wants to say. Ids are stored in ai_logs.context, so don't rename them. */
export const REPLY_INTENTS = [
  { id: "answer", label: "Answer questions" },
  { id: "offer", label: "Send an offer" },
  { id: "details", label: "Ask for details" },
  { id: "accept", label: "Accept the order" },
  { id: "decline", label: "Decline politely" },
  { id: "extension", label: "Ask for more time" },
  { id: "delivery", label: "Delivery message" },
  { id: "other", label: "Other" },
] as const;

export const REPLY_TONES = [
  { id: "friendly", label: "Friendly" },
  { id: "formal", label: "Formal" },
] as const;

export const REPLY_LENGTHS = [
  { id: "short", label: "Short" },
  { id: "detailed", label: "Detailed" },
] as const;

export type ReplyIntent = (typeof REPLY_INTENTS)[number]["id"];
export type ReplyTone = (typeof REPLY_TONES)[number]["id"];
export type ReplyLength = (typeof REPLY_LENGTHS)[number]["id"];

const ids = <T extends readonly { id: string }[]>(list: T) =>
  list.map((x) => x.id) as unknown as [T[number]["id"], ...T[number]["id"][]];

/** For z.enum(). */
export const REPLY_INTENT_IDS = ids(REPLY_INTENTS);
export const REPLY_TONE_IDS = ids(REPLY_TONES);
export const REPLY_LENGTH_IDS = ids(REPLY_LENGTHS);

/** What the AI buttons show for a signed-in user (badge "Your key" / "Site AI · N left"). Never contains a key. */
export interface AiUserStatus {
  /** AI can work for this user right now (their key, or the site key). */
  available: boolean;
  /** Which key their next request uses; null when not available. */
  source: "site" | "user" | null;
  /** Site AI uses left today; null = no per-user limit (admins) or their own key. */
  remaining: number | null;
  /** They may add their own key on the account page. */
  canAddKey: boolean;
  /** The site AI isn't for them ("require own keys"): they need their own key. */
  keyRequired: boolean;
}
