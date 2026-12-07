"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Version history for a text editor, kept in this browser only (localStorage).
 * Before anything replaces the editor text, the current text is saved as a version,
 * so the user can always go back. Nothing here is sent to a server.
 */

export type VersionSource = "original" | "polish" | "fix-all" | "template" | "manual" | "reply";

export type Version = { id: string; text: string; source: VersionSource; createdAt: number };

/** At most this many versions per message (the first one is always kept). */
export const MAX_VERSIONS = 20;

const SOURCES: VersionSource[] = ["original", "polish", "fix-all", "template", "manual", "reply"];

type Stored = { tag: string; versions: Version[] };

function isVersion(v: unknown): v is Version {
  const x = v as Version;
  return (
    !!x &&
    typeof x.id === "string" &&
    typeof x.text === "string" &&
    typeof x.createdAt === "number" &&
    SOURCES.includes(x.source)
  );
}

function read(key: string): Stored {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null") as Partial<Stored> | null;
    if (data && Array.isArray(data.versions)) {
      return { tag: typeof data.tag === "string" ? data.tag : "", versions: data.versions.filter(isVersion).slice(-MAX_VERSIONS) };
    }
  } catch {}
  return { tag: "", versions: [] };
}

let seq = 0;
const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Adds `text` unless it is empty or already saved; drops the oldest (never the first) above the limit. */
function add(list: Version[], text: string, source?: VersionSource): Version[] {
  if (!text.trim() || list.some((v) => v.text === text)) return list;
  const next = [...list, { id: newId(), text, source: source ?? (list.length ? "manual" : "original"), createdAt: Date.now() }];
  while (next.length > MAX_VERSIONS) next.splice(1, 1);
  return next;
}

/**
 * `save(text)` keeps the current text before it is replaced: the first one becomes
 * "Original", later ones "Your edit". `save(text, source)` records the new text an action
 * produced (polish, fix all, template…). `reset(tag)` starts a new history; `tag` is a free
 * string stored with it (the reply page keeps the buyer's message there).
 */
export function useVersionHistory(storageKey: string) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [tag, setTag] = useState("");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = read(storageKey);
    setVersions(stored.versions);
    setTag(stored.tag);
    setHydrated(true);
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (versions.length) localStorage.setItem(storageKey, JSON.stringify({ tag, versions } satisfies Stored));
      else localStorage.removeItem(storageKey);
    } catch {}
  }, [storageKey, hydrated, tag, versions]);

  const save = useCallback((text: string, source?: VersionSource) => setVersions((list) => add(list, text, source)), []);

  const reset = useCallback((nextTag = "") => {
    setVersions([]);
    setTag(nextTag);
  }, []);

  return { versions, tag, hydrated, save, reset };
}

const LABEL: Record<VersionSource, string> = {
  original: "Original",
  polish: "Polished",
  "fix-all": "Fix all",
  template: "Template",
  manual: "Your edit",
  reply: "AI reply",
};

/** Display labels by version id: "Original", "Polished", "Polished 2", "AI reply 2"… */
export function versionLabels(versions: Version[]): Map<string, string> {
  const seen: Partial<Record<VersionSource, number>> = {};
  const out = new Map<string, string>();
  for (const v of versions) {
    const n = (seen[v.source] = (seen[v.source] ?? 0) + 1);
    out.set(v.id, (v.source === "polish" || v.source === "reply") && n > 1 ? `${LABEL[v.source]} ${n}` : LABEL[v.source]);
  }
  return out;
}

/**
 * Replaces `ta.value[start..end]` with `next` the way typing would, so the browser's own
 * undo (Ctrl/Cmd+Z) can bring the old text back. The textarea's input event fires, so a
 * React `onChange` sees the new value. Returns false when the browser couldn't do it; the
 * caller should then set the value itself.
 */
export function replaceTextareaValue(
  ta: HTMLTextAreaElement | null,
  next: string,
  start = 0,
  end = ta?.value.length ?? 0,
): boolean {
  if (!ta) return false;
  const expected = ta.value.slice(0, start) + next + ta.value.slice(end);
  if (expected === ta.value) return true;
  try {
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(start, end);
    const ok = next ? document.execCommand("insertText", false, next) : document.execCommand("delete");
    return ok && ta.value === expected;
  } catch {
    return false;
  }
}
