/// <reference lib="webworker" />
import nspell from "nspell";

type Speller = ReturnType<typeof nspell>;

/** Frequent typos where the dictionary's own suggestions are weak. */
const TYPOS: Record<string, string> = {
  teh: "the", hte: "the", adn: "and", nad: "and", taht: "that", thier: "their", recieve: "receive",
  recieved: "received", wich: "which", becuase: "because", beacuse: "because", wiht: "with", waht: "what",
  thnks: "thanks", thx: "thanks", pls: "please", plz: "please", u: "you", ur: "your", alot: "a lot",
  untill: "until", tommorow: "tomorrow", tomorow: "tomorrow", seperate: "separate", occured: "occurred",
  definately: "definitely", acheive: "achieve", wierd: "weird", truely: "truly", goverment: "government",
  begining: "beginning", beleive: "believe", buisness: "business", calender: "calendar", collegue: "colleague",
  existance: "existence", grammer: "grammar", happend: "happened", knowlege: "knowledge", neccessary: "necessary",
  ocassion: "occasion", posible: "possible", reccomend: "recommend", recomend: "recommend", responsability: "responsibility",
  sucessful: "successful", succesful: "successful", tounge: "tongue", writting: "writing", youre: "you're",
  dont: "don't", cant: "can't", wont: "won't", didnt: "didn't", doesnt: "doesn't", im: "I'm", ive: "I've",
  isnt: "isn't", wasnt: "wasn't", couldnt: "couldn't", shouldnt: "shouldn't", wouldnt: "wouldn't",
};

/** Words that are fine in Fiverr / freelancing conversations. */
const EXTRA_WORDS = [
  "fiverr", "ok", "gigs", "upwork", "freelance", "freelancing", "figma", "wordpress", "shopify", "wix", "webflow",
  "seo", "ui", "ux", "api", "apis", "css", "html", "javascript", "typescript", "nextjs", "react", "frontend",
  "backend", "fullstack", "app", "apps", "logo", "logos", "mockup", "mockups", "wireframe", "wireframes",
  "photoshop", "illustrator", "canva", "png", "jpg", "jpeg", "svg", "pdf", "mp4", "gif", "url", "urls",
  "inbox", "dm", "covid", "emoji", "emojis", "hi", "hey", "hello", "thanks", "lol", "btw", "asap", "eta",
  "fyi", "info", "vs", "etc", "ai", "chatgpt", "youtube", "tiktok", "instagram", "linkedin", "facebook",
  "google", "gmail", "paypal", "payoneer", "whatsapp", "telegram", "skype", "zoom", "discord", "slack",
];

let speller: Speller | null = null;
let loading: Promise<Speller> | null = null;
const cache = new Map<string, string[] | null>();

function load(): Promise<Speller> {
  if (speller) return Promise.resolve(speller);
  loading ??= Promise.all([
    fetch("/dict/en.aff").then((r) => r.text()),
    fetch("/dict/en.dic").then((r) => r.text()),
  ]).then(([aff, dic]) => {
    const s = nspell(aff, dic);
    EXTRA_WORDS.forEach((w) => s.add(w));
    speller = s;
    return s;
  });
  return loading;
}

function matchCase(original: string, suggestion: string) {
  if (original === original.toUpperCase() && original.length > 1) return suggestion.toUpperCase();
  if (original[0] === original[0].toUpperCase()) return suggestion[0].toUpperCase() + suggestion.slice(1);
  return suggestion;
}

/** "Fiverr's", "client's" → check the word without the 's. */
function isPossessiveOfKnown(s: Speller, word: string) {
  const m = word.match(/^(.+)'s$/i);
  return !!m && (s.correct(m[1]) || s.correct(m[1].toLowerCase()));
}

function check(s: Speller, word: string): string[] | null {
  if (cache.has(word)) return cache.get(word)!;
  const lower = word.toLowerCase();
  let result: string[] | null = null;
  if (TYPOS[lower]) {
    result = [matchCase(word, TYPOS[lower])];
  } else if (!s.correct(word) && !s.correct(lower) && !isPossessiveOfKnown(s, word)) {
    result = [...new Set(s.suggest(word).map((w) => matchCase(word, w)))].slice(0, 3);
  }
  cache.set(word, result);
  return result;
}

self.onmessage = async (e: MessageEvent<{ id: number; words: string[] }>) => {
  const { id, words } = e.data;
  try {
    const s = await load();
    const results: Record<string, string[] | null> = {};
    for (const w of words) results[w] = check(s, w);
    self.postMessage({ id, results });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
