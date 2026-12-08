/** A piece of a word diff: text both versions share, or text only one of them has. */
export type DiffPart = { type: "same" | "del" | "add"; text: string };

/** Above this many token pairs the diff gives up on detail and shows a full replacement. */
const MAX_CELLS = 2_000_000;

const tokenize = (s: string) => s.match(/\s+|[^\s]+/g) ?? [];

/**
 * Word-level diff from `before` to `after` (longest common subsequence over words and
 * whitespace). Changes next to each other are grouped, so "a b c" → "x y c" reads as
 * "a b" removed, "x y" added rather than alternating single words.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = tokenize(before);
  const b = tokenize(after);

  // Shared start and end need no DP.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const raw: DiffPart[] = a.slice(0, start).map((text) => ({ type: "same", text }));
  const x = a.slice(start, endA);
  const y = b.slice(start, endB);
  const n = x.length;
  const m = y.length;

  if ((n + 1) * (m + 1) > MAX_CELLS) {
    raw.push(...x.map((text) => ({ type: "del" as const, text })), ...y.map((text) => ({ type: "add" as const, text })));
  } else {
    // lcs[i * (m + 1) + j] = length of the LCS of x[i..] and y[j..]
    const w = m + 1;
    const lcs = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        lcs[i * w + j] = x[i] === y[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (x[i] === y[j]) {
        raw.push({ type: "same", text: x[i] });
        i++;
        j++;
      } else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) {
        raw.push({ type: "del", text: x[i++] });
      } else {
        raw.push({ type: "add", text: y[j++] });
      }
    }
    while (i < n) raw.push({ type: "del", text: x[i++] });
    while (j < m) raw.push({ type: "add", text: y[j++] });
  }
  raw.push(...a.slice(endA).map((text) => ({ type: "same" as const, text })));

  return group(raw);
}

/** Folds whitespace between two changes into the change, then emits each run as "removed, then added". */
function group(parts: DiffPart[]): DiffPart[] {
  const out: DiffPart[] = [];
  let del = "";
  let add = "";
  const flush = () => {
    if (del) out.push({ type: "del", text: del });
    if (add) out.push({ type: "add", text: add });
    del = add = "";
  };
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k];
    const inRun = del || add;
    const nextChanged = parts[k + 1] && parts[k + 1].type !== "same";
    if (p.type === "same" && inRun && nextChanged && !p.text.trim()) {
      del += p.text;
      add += p.text;
    } else if (p.type === "del") {
      del += p.text;
    } else if (p.type === "add") {
      add += p.text;
    } else {
      flush();
      const last = out[out.length - 1];
      if (last?.type === "same") last.text += p.text;
      else out.push({ ...p });
    }
  }
  flush();
  return out;
}
