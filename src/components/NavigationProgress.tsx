"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * A thin green bar at the top of the window that starts the moment an internal link is
 * clicked and finishes when the new page is shown (after any loading screen), so navigation
 * always feels responsive.
 */
export default function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Start on a click on a link to another page of this site.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      // Same page (or only a #hash change): nothing loads.
      if (url.pathname === location.pathname && url.search === location.search) return;
      setState("loading");
      if (safety.current) clearTimeout(safety.current);
      // Never leave the bar stuck if the navigation was cancelled.
      safety.current = setTimeout(() => setState("done"), 10_000);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The URL changed. With a loading screen (loading.tsx) that happens before the page is
  // ready, so finish only once no loading screen ([data-route-loading]) is left.
  useEffect(() => {
    if (state !== "loading") return;
    const finishIfReady = () => {
      if (document.querySelector("[data-route-loading]")) return false;
      setState("done");
      return true;
    };
    if (finishIfReady()) return;
    const observer = new MutationObserver(() => {
      if (finishIfReady()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
    // Only re-check when the URL changes; "state" is read, not watched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search]);

  useEffect(() => {
    if (state !== "done") return;
    if (safety.current) clearTimeout(safety.current);
    const t = setTimeout(() => setState("idle"), 400);
    return () => clearTimeout(t);
  }, [state]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 transition-opacity duration-300 ${state === "idle" ? "opacity-0" : "opacity-100"}`}
    >
      <div
        className="h-full bg-emerald-500 shadow-[0_0_8px_rgb(16_185_129/0.6)]"
        style={{
          width: state === "idle" ? "0%" : state === "loading" ? "85%" : "100%",
          // Quick start, then a slow crawl while waiting; a fast finish.
          transition: state === "loading" ? "width 8s cubic-bezier(0.1, 0.8, 0.2, 1)" : state === "done" ? "width 200ms ease-out" : "none",
        }}
      />
    </div>
  );
}
