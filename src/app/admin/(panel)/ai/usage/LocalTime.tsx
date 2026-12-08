"use client";

import { useEffect, useState } from "react";

/** A time shown in the viewer's own time zone (the server doesn't know it), e.g. "Tue 9:00 AM (in 5 h 12 min)". */
export default function LocalTime({ iso, mode = "time", relative = false }: { iso: string; mode?: "time" | "datetime"; relative?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const at = new Date(iso);
    const format = () => {
      const local = at.toLocaleString(undefined, {
        weekday: mode === "time" ? "short" : undefined,
        month: mode === "datetime" ? "short" : undefined,
        day: mode === "datetime" ? "numeric" : undefined,
        hour: "numeric",
        minute: "2-digit",
      });
      if (!relative) return local;
      const mins = Math.max(0, Math.round((at.getTime() - Date.now()) / 60_000));
      const h = Math.floor(mins / 60);
      return `${local} (in ${h ? `${h} h ` : ""}${mins % 60} min)`;
    };
    setText(format());
    if (!relative) return;
    const t = setInterval(() => setText(format()), 30_000);
    return () => clearInterval(t);
  }, [iso, mode, relative]);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text ?? "…"}
    </time>
  );
}
