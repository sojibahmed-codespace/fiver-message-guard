/**
 * sessionStorage key used to hand a message over to the checker on "/": the templates
 * page, the reply assistant and "Sign in to use AI" put the text here before going there.
 */
export const HANDOFF_KEY = "fmg-handoff";
/** Where the handed-over text came from, so the checker's version history can label it. */
const HANDOFF_SOURCE_KEY = "fmg-handoff-source";

export type HandoffSource = "template" | "reply";

/** Hands `text` to the checker (call before navigating to "/"). No source = the user's own text. */
export function handOff(text: string, source?: HandoffSource) {
  try {
    sessionStorage.setItem(HANDOFF_KEY, text);
    if (source) sessionStorage.setItem(HANDOFF_SOURCE_KEY, source);
    else sessionStorage.removeItem(HANDOFF_SOURCE_KEY);
  } catch {}
}

/** Reads and removes a handed-over message. */
export function takeHandoff(): { text: string; source?: HandoffSource } | null {
  try {
    const text = sessionStorage.getItem(HANDOFF_KEY);
    const source = sessionStorage.getItem(HANDOFF_SOURCE_KEY);
    sessionStorage.removeItem(HANDOFF_KEY);
    sessionStorage.removeItem(HANDOFF_SOURCE_KEY);
    if (text === null) return null;
    return { text, source: source === "template" || source === "reply" ? source : undefined };
  } catch {
    return null;
  }
}
