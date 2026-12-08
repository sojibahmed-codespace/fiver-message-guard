"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { analyzeMessage, type PolicyConfig } from "@/lib/analyzer";
import { handOff } from "@/lib/handoff";
import {
  MINE_CATEGORY,
  VARIABLES,
  fillTemplate,
  templateVariables,
  variableLabel,
  type Template,
  type TemplateCategoryInfo,
} from "@/lib/templates";

/* Same keys as the checker's template picker, so both share your values and saved templates. */
const VALUES_KEY = "fmg-template-values";
const MINE_KEY = "fmg-my-templates";
const FAVS_KEY = "fmg-template-favs";
const RECENT_KEY = "fmg-template-recent";
const WORDS_KEY = "fmg-custom-words";
const MAX_RECENT = 8;

type Mine = { id: string; title: string; body: string };
type Draft = { id?: string; title: string; body: string };

/** Plays the exit animation, then runs `done` (e.g. unmount). */
function useExit(ms = 200) {
  const [leaving, setLeaving] = useState(false);
  const busy = useRef(false);
  const leave = useCallback(
    (done: () => void) => {
      if (busy.current) return;
      busy.current = true;
      setLeaving(true);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.setTimeout(done, reduce ? 0 : ms);
    },
    [ms],
  );
  return [leaving, leave] as const;
}

/** A soft green pulse around a field, to show where to type. */
function pulse(el: HTMLElement | null) {
  if (!el) return;
  el.focus();
  el.animate?.(
    [{ boxShadow: "0 0 0 0 rgba(16,185,129,0.55)" }, { boxShadow: "0 0 0 10px rgba(16,185,129,0)" }],
    { duration: 700, easing: "ease-out" },
  );
}

const load = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const save = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};

export default function TemplatesPageClient({
  templates,
  categories,
  policyConfig,
}: {
  templates: Template[];
  categories: TemplateCategoryInfo[];
  policyConfig: PolicyConfig;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [values, setValues] = useState<Record<string, string>>({});
  const [mine, setMine] = useState<Mine[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [customWords, setCustomWords] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  /* ---------- Load and save (this browser only) ---------- */
  useEffect(() => {
    const defaults = Object.fromEntries(
      Object.entries(VARIABLES)
        .filter(([, v]) => v.default)
        .map(([k, v]) => [k, v.default!]),
    );
    setValues({ ...defaults, ...load<Record<string, string>>(VALUES_KEY, {}) });
    setMine(load<Mine[]>(MINE_KEY, []));
    setFavs(load<string[]>(FAVS_KEY, []));
    setRecent(load<string[]>(RECENT_KEY, []));
    try {
      setCustomWords(
        (localStorage.getItem(WORDS_KEY) ?? "")
          .split(",")
          .map((w) => w.trim())
          .filter(Boolean),
      );
    } catch {}
    // A shared link (?t=id) opens that template.
    const t = new URLSearchParams(window.location.search).get("t");
    if (t) setOpenId(t);
    setReady(true);
  }, []);
  useEffect(() => void (ready && save(VALUES_KEY, values)), [ready, values]);
  useEffect(() => void (ready && save(MINE_KEY, mine)), [ready, mine]);
  useEffect(() => void (ready && save(FAVS_KEY, favs)), [ready, favs]);
  useEffect(() => void (ready && save(RECENT_KEY, recent)), [ready, recent]);

  // "/" focuses the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA/.test(el.tagName) && !el.isContentEditable) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------- Data ---------- */
  const all: Template[] = useMemo(
    () => [
      ...templates,
      ...mine.map((m) => ({ id: m.id, category: MINE_CATEGORY.id, title: m.title, description: "Saved by you", body: m.body })),
    ],
    [templates, mine],
  );
  const byId = useMemo(() => new Map(all.map((t) => [t.id, t])), [all]);
  const catTitle = useMemo(() => new Map([...categories, MINE_CATEGORY].map((c) => [c.id, c.title])), [categories]);

  const tabs = useMemo(
    () => [
      { id: "all", title: "All", count: all.length },
      { id: "favorites", title: "Favorites", count: favs.filter((id) => byId.has(id)).length },
      { id: "recent", title: "Recently used", count: recent.filter((id) => byId.has(id)).length },
      ...categories.map((c) => ({ id: c.id, title: c.title, count: all.filter((t) => t.category === c.id).length })),
      { id: MINE_CATEGORY.id, title: MINE_CATEGORY.title, count: mine.length },
    ],
    [all, byId, categories, favs, recent, mine.length],
  );

  const list = useMemo(() => {
    let base: Template[];
    if (category === "favorites") base = favs.map((id) => byId.get(id)).filter((t): t is Template => !!t);
    else if (category === "recent") base = recent.map((id) => byId.get(id)).filter((t): t is Template => !!t);
    else base = category === "all" ? all : all.filter((t) => t.category === category);
    const q = query.trim().toLowerCase();
    if (!q) return base;
    const words = q.split(/\s+/);
    return base
      .map((t) => {
        const title = t.title.toLowerCase();
        const hay = `${title} ${t.description} ${t.body}`.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return null;
        return { t, rank: words.every((w) => title.includes(w)) ? 0 : 1 };
      })
      .filter((x): x is { t: Template; rank: number } => !!x)
      .sort((a, b) => a.rank - b.rank)
      .map((x) => x.t);
  }, [all, byId, category, favs, recent, query]);

  const open = openId ? (byId.get(openId) ?? null) : null;

  /* ---------- Actions ---------- */
  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 1800);
  }, []);

  const openTemplate = useCallback((id: string | null) => {
    setOpenId(id);
    const url = id ? `${window.location.pathname}?t=${encodeURIComponent(id)}` : window.location.pathname;
    window.history.replaceState(null, "", url);
  }, []);

  const markUsed = (id: string) => setRecent((r) => [id, ...r.filter((x) => x !== id)].slice(0, MAX_RECENT));
  const toggleFav = (id: string) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [id, ...f]));

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      markUsed(id);
      flash("Copied to clipboard");
    } catch {
      flash("Couldn't copy. Select the text and copy it.");
    }
  }

  function openInChecker(id: string, text: string) {
    markUsed(id);
    handOff(text, "template");
    router.push("/");
  }

  function saveDraft(d: Draft) {
    const title = d.title.trim() || `My template ${mine.length + 1}`;
    const body = d.body.trim();
    if (!body) return;
    if (d.id) {
      setMine((m) => m.map((x) => (x.id === d.id ? { ...x, title, body } : x)));
      flash("Template updated");
    } else {
      const id = `mine-${Date.now()}`;
      setMine((m) => [...m, { id, title, body }]);
      setCategory(MINE_CATEGORY.id);
      flash("Template saved");
    }
    setDraft(null);
  }

  function deleteMine(id: string) {
    if (!window.confirm("Delete this template? This can't be undone.")) return;
    setMine((m) => m.filter((x) => x.id !== id));
    setFavs((f) => f.filter((x) => x !== id));
    setRecent((r) => r.filter((x) => x !== id));
    openTemplate(null);
    flash("Template deleted");
  }

  /* ---------- UI ---------- */
  return (
    <>
      {/* Search and "New template" sit on the green band, above the cards. */}
      <div className="relative -mt-[76px] mb-10 flex animate-fade-up gap-2 sm:-mt-[92px] sm:gap-3 lg:mb-6">
        <div className="relative max-w-2xl flex-1">
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400">
            <SearchIcon />
          </span>
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates"
            aria-label="Search templates"
            className="h-12 w-full rounded-2xl border-0 bg-white pl-11 pr-24 text-[15px] text-neutral-900 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)] outline-none ring-1 ring-black/5 placeholder:text-neutral-400 focus:ring-2 focus:ring-emerald-400 sm:h-14 dark:bg-neutral-900 dark:text-white [&::-webkit-search-cancel-button]:hidden"
          />
          <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-neutral-400" aria-live="polite">
            {query.trim() ? (
              `${list.length} result${list.length === 1 ? "" : "s"}`
            ) : (
              <kbd className="hidden rounded-md border border-neutral-200 px-1.5 sm:inline dark:border-neutral-700">/</kbd>
            )}
          </span>
        </div>
        <button
          onClick={() => setDraft({ title: "", body: "" })}
          aria-label="New template"
          className="inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl bg-white px-4 text-sm font-semibold text-emerald-900 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)] transition hover:bg-emerald-50 active:scale-[0.97] sm:h-14 sm:px-5"
        >
          <PlusIcon />
          <span className="hidden sm:inline">New template</span>
        </button>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-6">
        {/* Categories: a list on desktop, a scrolling row on phones. */}
        <nav
          aria-label="Template categories"
          style={{ animationDelay: "120ms" }}
          className="-mx-4 flex animate-fade-up gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:sticky lg:top-6 lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:rounded-[20px] lg:bg-white lg:p-2.5 lg:shadow-[0_10px_40px_-12px_rgba(0,0,0,0.18)] lg:ring-1 lg:ring-black/[0.04] dark:lg:bg-neutral-900 dark:lg:ring-white/10"
        >
          {tabs.map((t, i) => {
            const on = category === t.id;
            return (
              <div key={t.id} className="contents">
                {(i === 3 || t.id === MINE_CATEGORY.id) && (
                  <span aria-hidden className="mx-2 my-1.5 hidden h-px bg-neutral-100 lg:block dark:bg-neutral-800" />
                )}
                <button
                  onClick={() => setCategory(t.id)}
                  aria-pressed={on}
                  className={`flex shrink-0 items-center justify-between gap-3 rounded-full px-3.5 py-1.5 text-left text-sm transition lg:rounded-xl lg:py-2 ${
                    on
                      ? "bg-emerald-900 font-medium text-white lg:bg-emerald-50 lg:text-emerald-800 dark:lg:bg-emerald-500/10 dark:lg:text-emerald-300"
                      : "bg-white text-neutral-600 shadow-sm ring-1 ring-black/5 hover:text-neutral-900 lg:bg-transparent lg:shadow-none lg:ring-0 lg:hover:bg-neutral-50 dark:bg-neutral-900 dark:text-neutral-300 dark:lg:hover:bg-neutral-800"
                  }`}
                >
                  <span className="flex items-center gap-2 whitespace-nowrap">
                    {t.id === "favorites" && <StarIcon filled={on} />}
                    {t.id === "recent" && <ClockIcon />}
                    {t.title}
                  </span>
                  <span className="text-xs tabular-nums opacity-60">{t.count}</span>
                </button>
              </div>
            );
          })}
        </nav>

        <section className="min-w-0">
          {list.length === 0 ? (
            <EmptyList category={category} query={query} onClear={() => setQuery("")} onNew={() => setDraft({ title: "", body: "" })} />
          ) : (
            <ul key={`${category}|${query.trim()}`} className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((t, index) => {
                const blanks = templateVariables(t.body).filter((v) => !values[v]?.trim()).length;
                const fav = favs.includes(t.id);
                return (
                  <li key={t.id} style={{ "--i": index } as React.CSSProperties}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => openTemplate(t.id)}
                      onKeyDown={(e) => {
                        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          openTemplate(t.id);
                        }
                      }}
                      className="group flex h-full cursor-pointer flex-col rounded-[20px] bg-white p-5 shadow-[0_6px_24px_-12px_rgba(0,0,0,0.16)] ring-1 ring-black/[0.05] outline-none transition hover:-translate-y-0.5 hover:shadow-[0_14px_36px_-14px_rgba(0,0,0,0.25)] focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-neutral-900 dark:ring-white/10"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                          {catTitle.get(t.category) ?? "Template"}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFav(t.id);
                          }}
                          aria-pressed={fav}
                          aria-label={fav ? "Remove from favorites" : "Add to favorites"}
                          className={`-m-1 grid h-8 w-8 place-items-center rounded-lg transition hover:bg-neutral-100 dark:hover:bg-neutral-800 ${
                            fav ? "text-amber-500" : "text-neutral-300 hover:text-neutral-500"
                          }`}
                        >
                          <span key={String(fav)} className={`block ${fav ? "animate-star" : ""}`}>
                            <StarIcon filled={fav} />
                          </span>
                        </button>
                      </div>
                      <p className="mt-3 font-semibold leading-snug text-neutral-900 group-hover:text-emerald-800 dark:text-white dark:group-hover:text-emerald-300">
                        {t.title}
                      </p>
                      <p className="mt-1 text-[13px] leading-5 text-neutral-500">{t.description}</p>
                      <div className="mt-3 line-clamp-3 flex-1 text-[13px] leading-5 text-neutral-600 dark:text-neutral-400">
                        <Preview body={cardBody(t.body)} values={values} compact />
                      </div>
                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-neutral-100 pt-3 dark:border-neutral-800">
                        <span className={`text-xs ${blanks ? "text-violet-600 dark:text-violet-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                          {blanks ? `${blanks} blank${blanks > 1 ? "s" : ""} to fill` : "Ready to use"}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (blanks) openTemplate(t.id);
                            else void copyText(t.id, fillTemplate(t.body, values));
                          }}
                          className="rounded-lg px-2.5 py-1 text-[13px] font-medium text-neutral-600 ring-1 ring-inset ring-neutral-200 transition hover:bg-neutral-50 hover:text-neutral-900 dark:text-neutral-300 dark:ring-neutral-700 dark:hover:bg-neutral-800"
                        >
                          {blanks ? "Fill in" : "Copy"}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {open && (
        <TemplatePanel
          key={open.id}
          template={open}
          categoryTitle={catTitle.get(open.category) ?? ""}
          values={values}
          setValues={setValues}
          fav={favs.includes(open.id)}
          onFav={() => toggleFav(open.id)}
          onClose={() => openTemplate(null)}
          onCopy={(text) => copyText(open.id, text)}
          onUse={(text) => openInChecker(open.id, text)}
          onShare={async () => {
            try {
              await navigator.clipboard.writeText(window.location.href);
              flash("Link copied");
            } catch {}
          }}
          onEdit={open.category === MINE_CATEGORY.id ? () => setDraft({ id: open.id, title: open.title, body: open.body }) : undefined}
          onDelete={open.category === MINE_CATEGORY.id ? () => deleteMine(open.id) : undefined}
          onSaveCopy={(body) => setDraft({ title: `${open.title} (my version)`, body })}
          customWords={customWords}
          policyConfig={policyConfig}
        />
      )}

      {draft && (
        <DraftDialog draft={draft} onCancel={() => setDraft(null)} onSave={saveDraft} customWords={customWords} policyConfig={policyConfig} />
      )}

      {toast && (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
          <span key={toast} className="animate-toast rounded-full bg-neutral-900 px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-white dark:text-neutral-900">{toast}</span>
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Side panel: fill in the blanks, edit, copy                          */
/* ------------------------------------------------------------------ */

function TemplatePanel({
  template,
  categoryTitle,
  values,
  setValues,
  fav,
  onFav,
  onClose,
  onCopy,
  onUse,
  onShare,
  onEdit,
  onDelete,
  onSaveCopy,
  customWords,
  policyConfig,
}: {
  template: Template;
  categoryTitle: string;
  values: Record<string, string>;
  setValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  fav: boolean;
  onFav: () => void;
  onClose: () => void;
  onCopy: (text: string) => Promise<void> | void;
  onUse: (text: string) => void;
  onShare: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onSaveCopy: (body: string) => void;
  customWords: string[];
  policyConfig: PolicyConfig;
}) {
  const vars = templateVariables(template.body);
  const missing = vars.filter((v) => !values[v]?.trim());
  const filled = fillTemplate(template.body, values);
  // Your own wording for this one message; null = the template as filled in.
  const [edited, setEdited] = useState<string | null>(null);
  const text = edited ?? filled;
  const issues = useMemo(() => analyzeMessage(text, customWords, policyConfig).findings.length, [text, customWords, policyConfig]);
  const [leaving, leave] = useExit(220);
  const close = useCallback(() => leave(onClose), [leave, onClose]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [close]);

  const focusField = (v: string) => pulse(document.getElementById(`tv-${v}`));

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end bg-neutral-950/40 backdrop-blur-[2px] ${leaving ? "animate-fade-out" : "animate-fade-in"}`}
      onClick={close}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={template.title}
        onClick={(e) => e.stopPropagation()}
        className={`flex h-full w-full flex-col bg-white shadow-2xl sm:max-w-[600px] sm:rounded-l-3xl dark:bg-neutral-900 ${leaving ? "animate-drawer-out" : "animate-drawer-in"}`}
      >
        {/* Header */}
        <div className="flex items-start gap-3 border-b border-neutral-100 px-5 py-4 sm:px-6 dark:border-neutral-800">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{categoryTitle}</p>
            <h2 className="mt-1 text-lg font-bold leading-snug tracking-tight">{template.title}</h2>
            <p className="mt-0.5 text-sm text-neutral-500">{template.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <IconButton label={fav ? "Remove from favorites" : "Add to favorites"} onClick={onFav} className={fav ? "text-amber-500" : ""}>
              <span key={String(fav)} className={`block ${fav ? "animate-star" : ""}`}>
                <StarIcon filled={fav} />
              </span>
            </IconButton>
            <IconButton label="Copy link to this template" onClick={onShare}>
              <LinkIcon />
            </IconButton>
            <IconButton label="Close" onClick={close}>
              <CloseIcon />
            </IconButton>
          </div>
        </div>

        <div className="stagger min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 [&>*]:[animation-delay:calc(120ms+var(--i,0)*70ms)]">
          {vars.length > 0 && (
            <section className="mb-6" style={{ "--i": 0 } as React.CSSProperties}>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold">Fill in the blanks</h3>
                <p className="text-xs text-neutral-500">Saved for next time</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {vars.map((v) => (
                  <label key={v} className="block">
                    <span className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400">{variableLabel(v)}</span>
                    <input
                      id={`tv-${v}`}
                      value={values[v] ?? ""}
                      onChange={(e) => {
                        setValues((x) => ({ ...x, [v]: e.target.value }));
                        setEdited(null);
                      }}
                      placeholder={VARIABLES[v]?.example ? `e.g. ${VARIABLES[v].example}` : ""}
                      className={`w-full rounded-xl border bg-white px-3 py-2 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:bg-neutral-950 ${
                        values[v]?.trim() ? "border-neutral-200 dark:border-neutral-700" : "border-violet-200 dark:border-violet-500/30"
                      }`}
                    />
                  </label>
                ))}
              </div>
            </section>
          )}

          <section style={{ "--i": 1 } as React.CSSProperties}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold">Message</h3>
              {edited === null ? (
                <button onClick={() => setEdited(filled)} className="text-[13px] font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                  Edit text
                </button>
              ) : (
                <div className="flex gap-3 text-[13px] font-medium">
                  <button onClick={() => onSaveCopy(edited)} className="text-emerald-700 hover:underline dark:text-emerald-400">
                    Save as my template
                  </button>
                  <button onClick={() => setEdited(null)} className="text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
                    Reset
                  </button>
                </div>
              )}
            </div>
            {edited === null ? (
              <div className="whitespace-pre-wrap rounded-2xl bg-neutral-50 p-4 text-[15px] leading-7 text-neutral-800 ring-1 ring-inset ring-neutral-100 dark:bg-neutral-950 dark:text-neutral-200 dark:ring-neutral-800">
                <Preview body={template.body} values={values} onBlank={focusField} />
              </div>
            ) : (
              <textarea
                value={edited}
                onChange={(e) => setEdited(e.target.value)}
                rows={Math.min(18, Math.max(8, edited.split("\n").length + 2))}
                autoFocus
                spellCheck
                className="animate-fade-in w-full resize-y rounded-2xl border border-emerald-300 bg-white p-4 text-[15px] leading-7 outline-none ring-2 ring-emerald-500/15 dark:border-emerald-500/40 dark:bg-neutral-950"
              />
            )}
            <p className={`mt-2 text-xs ${issues ? "text-amber-700 dark:text-amber-400" : "text-neutral-500"}`}>
              {issues
                ? `${issues} word${issues > 1 ? "s" : ""} may break Fiverr's rules. Open it in the checker to see why.`
                : "Checked against Fiverr's rules."}
            </p>
          </section>

          {(onEdit || onDelete) && (
            <div className="mt-6 flex gap-4 border-t border-neutral-100 pt-4 text-[13px] font-medium dark:border-neutral-800">
              {onEdit && (
                <button onClick={onEdit} className="text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white">
                  Edit template
                </button>
              )}
              {onDelete && (
                <button onClick={onDelete} className="text-red-600 hover:text-red-700 dark:text-red-400">
                  Delete template
                </button>
              )}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="border-t border-neutral-100 px-5 py-4 sm:px-6 dark:border-neutral-800">
          {missing.length > 0 && edited === null && (
            <p className="mb-3 text-xs text-violet-700 dark:text-violet-400">
              {missing.length} blank{missing.length > 1 ? "s" : ""} left:{" "}
              {missing.map((v, i) => (
                <span key={v}>
                  {i > 0 && ", "}
                  <button onClick={() => focusField(v)} className="font-medium underline underline-offset-2">
                    {variableLabel(v)}
                  </button>
                </span>
              ))}
            </p>
          )}
          <div className="flex gap-2">
            <button
              onClick={async () => {
                await onCopy(text);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1600);
              }}
              className="flex-1 rounded-xl px-4 py-3 text-sm font-semibold text-neutral-800 ring-1 ring-inset ring-neutral-200 transition hover:bg-neutral-50 active:scale-[0.98] dark:text-neutral-100 dark:ring-neutral-700 dark:hover:bg-neutral-800"
            >
              <span key={String(copied)} className="inline-flex animate-fade-in items-center gap-1.5">
                {copied && <CheckIcon />}
                {copied ? "Copied" : "Copy message"}
              </span>
            </button>
            <button
              onClick={() => leave(() => onUse(text))}
              className="flex-1 rounded-xl bg-emerald-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 active:scale-[0.98]"
            >
              Open in checker
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* New / edit your own template                                        */
/* ------------------------------------------------------------------ */

const QUICK_VARS = ["buyer_name", "your_name", "service", "days", "date", "price"];

function DraftDialog({
  draft,
  onCancel,
  onSave,
  customWords,
  policyConfig,
}: {
  draft: Draft;
  onCancel: () => void;
  onSave: (d: Draft) => void;
  customWords: string[];
  policyConfig: PolicyConfig;
}) {
  const [title, setTitle] = useState(draft.title);
  const [body, setBody] = useState(draft.body);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const issues = useMemo(() => analyzeMessage(body, customWords, policyConfig).findings, [body, customWords, policyConfig]);
  const [leaving, leave] = useExit(200);
  const cancel = useCallback(() => leave(onCancel), [leave, onCancel]);
  const [shake, setShake] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cancel]);

  function insertVar(v: string) {
    const ta = bodyRef.current;
    const token = `{{${v}}}`;
    if (!ta) return setBody((b) => b + token);
    const { selectionStart: s, selectionEnd: e } = ta;
    const next = body.slice(0, s) + token + body.slice(e);
    setBody(next);
    requestAnimationFrame(() => {
      pulse(ta);
      ta.setSelectionRange(s + token.length, s + token.length);
    });
  }

  return (
    <div
      className={`fixed inset-0 z-[55] flex items-end justify-center bg-neutral-950/40 backdrop-blur-[2px] sm:items-center sm:p-6 ${leaving ? "animate-fade-out" : "animate-fade-in"}`}
      onClick={cancel}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={draft.id ? "Edit template" : "New template"}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) {
            setShake((n) => n + 1);
            bodyRef.current?.focus();
            return;
          }
          leave(() => onSave({ id: draft.id, title, body }));
        }}
        className={`flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-neutral-900 ${
          leaving ? "animate-sheet-out sm:animate-pop-out" : "animate-sheet-in sm:animate-pop-in"
        }`}
      >
        <div className="flex items-center justify-between border-b border-neutral-100 px-6 py-4 dark:border-neutral-800">
          <div>
            <h2 className="text-lg font-bold tracking-tight">{draft.id ? "Edit template" : "New template"}</h2>
            <p className="text-xs text-neutral-500">Saved in this browser only, under “My templates”.</p>
          </div>
          <IconButton label="Close" onClick={cancel}>
            <CloseIcon />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Name</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Thank you after delivery"
              autoFocus
              className="w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-950"
            />
          </label>
          <label key={shake} className={`mt-4 block ${shake ? "animate-shake" : ""}`}>
            <span className="mb-1 block text-sm font-medium">Message</span>
            <textarea
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={9}
              spellCheck
              placeholder={"Hi there,\n\nThanks for your order..."}
              className="w-full resize-y rounded-xl border border-neutral-200 px-3 py-2.5 text-sm leading-6 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-950"
            />
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-neutral-500">Add a blank:</span>
            {QUICK_VARS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => insertVar(v)}
                className="rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-medium text-violet-700 hover:bg-violet-100 dark:bg-violet-500/10 dark:text-violet-300"
              >
                {variableLabel(v)}
              </button>
            ))}
          </div>
          {body.trim() && (
            <div
              key={issues.length ? "warn" : "ok"}
              className={`mt-4 animate-fade-in rounded-xl px-3 py-2.5 text-[13px] leading-5 ${
                issues.length
                  ? "bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"
                  : "bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"
              }`}
            >
              {issues.length ? (
                <>
                  <span className="font-semibold">Check these words:</span>{" "}
                  {[...new Set(issues.map((f) => `“${f.match}”`))].slice(0, 5).join(", ")}. They may break Fiverr&apos;s rules.
                </>
              ) : (
                <>
                  <span className="font-semibold">Looks good.</span> No words that break Fiverr&apos;s rules.
                </>
              )}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-neutral-100 px-6 py-4 dark:border-neutral-800">
          <button
            type="button"
            onClick={cancel}
            className="rounded-xl px-4 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.97] ${body.trim() ? "" : "opacity-50"}`}
          >
            {draft.id ? "Save changes" : "Save template"}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Card preview: the message without its greeting, as one paragraph. */
const cardBody = (body: string) =>
  body
    .replace(/^\s*(hi|hello|dear)[^\n]*\n+/i, "")
    .replace(/\s*\n+\s*/g, " ")
    .trim();

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

function EmptyList({ category, query, onClear, onNew }: { category: string; query: string; onClear: () => void; onNew: () => void }) {
  let title = "No templates here yet";
  let text: React.ReactNode = null;
  if (query.trim()) {
    title = "Nothing matches your search";
    text = (
      <button onClick={onClear} className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
        Clear search
      </button>
    );
  } else if (category === "favorites") {
    text = "Tap the star on a template to keep it here.";
  } else if (category === "recent") {
    text = "Templates you copy or open in the checker show up here.";
  } else if (category === MINE_CATEGORY.id) {
    text = (
      <>
        Write your own and reuse it any time.{" "}
        <button onClick={onNew} className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
          New template
        </button>
      </>
    );
  }
  return (
    <div className="animate-fade-up rounded-[20px] bg-white px-6 py-16 text-center shadow-[0_6px_24px_-12px_rgba(0,0,0,0.16)] ring-1 ring-black/[0.05] dark:bg-neutral-900 dark:ring-white/10">
      <p className="font-semibold">{title}</p>
      {text && <p className="mt-1.5 text-sm text-neutral-500">{text}</p>}
    </div>
  );
}

function Preview({
  body,
  values,
  compact,
  onBlank,
}: {
  body: string;
  values: Record<string, string>;
  compact?: boolean;
  onBlank?: (name: string) => void;
}) {
  const parts = body.split(/(\{\{\s*\w+\s*\}\})/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\{\{\s*(\w+)\s*\}\}$/);
        if (!m) return <span key={i}>{p}</span>;
        const v = values[m[1]]?.trim();
        if (v)
          return (
            <span key={i} className={compact ? "" : "rounded bg-emerald-100/80 px-0.5 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200"}>
              {v}
            </span>
          );
        const cls = "rounded bg-violet-100 px-1 font-medium text-violet-700 dark:bg-violet-500/20 dark:text-violet-300";
        return onBlank ? (
          <button key={i} type="button" onClick={() => onBlank(m[1])} title="Fill this in" className={`${cls} text-[14px] hover:bg-violet-200`}>
            {variableLabel(m[1])}
          </button>
        ) : (
          <span key={i} className={cls}>
            {variableLabel(m[1])}
          </span>
        );
      })}
    </>
  );
}

function IconButton({ label, onClick, className = "", children }: { label: string; onClick: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`grid h-9 w-9 place-items-center rounded-xl text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-white ${className}`}
    >
      {children}
    </button>
  );
}

const I = (d: React.ReactNode, size = 16, fill = "none") => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);
const SearchIcon = () => I(<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>, 18);
const CheckIcon = () => I(<path d="M20 6 9 17l-5-5" />, 15);
const PlusIcon = () => I(<path d="M12 5v14M5 12h14" />);
const CloseIcon = () => I(<path d="M18 6 6 18M6 6l12 12" />, 18);
const ClockIcon = () => I(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>, 15);
const LinkIcon = () => I(<><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>, 17);
const StarIcon = ({ filled }: { filled?: boolean }) =>
  I(<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z" />, 16, filled ? "currentColor" : "none");
