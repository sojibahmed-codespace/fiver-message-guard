"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { MeResponse } from "@/app/api/me/route";

/**
 * The signed-in user on static pages, loaded from GET /api/me after the page loads.
 *
 * The "fmg_signed_in" cookie (set at sign-in, cleared at sign-out) is only a UI hint: it decides
 * whether to show a loading avatar or "Sign in" right away, so signed-in users don't see
 * "Sign in" flash. Access is always checked on the server.
 */

export type Me = NonNullable<MeResponse>;

const HINT = "fmg_signed_in=1";

function readHint(): boolean {
  return document.cookie.split(/;\s*/).includes(HINT);
}

/** One request shared by every component on the page; asked again when the hint changes (sign-in / sign-out). */
let shared: { hint: boolean; promise: Promise<Me | null> } | null = null;

function loadMe(hint: boolean): Promise<Me | null> {
  if (!shared || shared.hint !== hint) {
    const promise = fetch("/api/me", { cache: "no-store", credentials: "same-origin" })
      .then((r) => (r.ok ? (r.json() as Promise<MeResponse>) : null))
      .catch(() => null);
    shared = { hint, promise };
  }
  return shared.promise;
}

const noop = () => () => {};

/**
 * `undefined` while unknown (server render, or signed-in hint but not loaded yet),
 * `null` when signed out, or the user.
 */
export function useMe(): Me | null | undefined {
  // null on the server and during hydration, so the server HTML and the first client render match.
  const hint = useSyncExternalStore(noop, readHint, () => null);
  const [loaded, setLoaded] = useState<{ hint: boolean; me: Me | null } | null>(null);

  useEffect(() => {
    if (hint === null) return;
    let live = true;
    loadMe(hint).then((me) => live && setLoaded({ hint, me }));
    return () => {
      live = false;
    };
  }, [hint]);

  if (hint === null) return undefined;
  if (loaded && loaded.hint === hint) return loaded.me;
  // Not loaded yet: no hint means signed out (the request may still find an older session).
  return hint ? undefined : null;
}
