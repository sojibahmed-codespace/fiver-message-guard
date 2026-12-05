"use client";

import { useEffect, useMemo, useState } from "react";
import {
  MINE_CATEGORY,
  VARIABLES,
  fillTemplate,
  templateVariables,
  variableLabel,
  type Template,
  type TemplateCategoryInfo,
} from "@/lib/templates";

const VALUES_KEY = "fmg-template-values";
const MINE_KEY = "fmg-my-templates";

type Mine = { id: string; title: string; body: string };

interface Props {
  templates: Template[];
  categories: TemplateCategoryInfo[];
  /** Called with the filled-in text when the user picks "Use". */
  onUse: (text: string) => void;
  useLabel?: string;
  /** Current editor text, offered for "Save as template". */
  currentText?: string;
  /** Taller layout for the standalone page. */
  variant?: "modal" | "page";
}

export default function TemplateBrowser({ templates, categories, onUse, useLabel = "Use template", currentText = "", variant = "modal" }: Props) {
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [mine, setMine] = useState<Mine[]>([]);
  const [newName, setNewName] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const defaults = Object.fromEntries(
        Object.entries(VARIABLES).filter(([, v]) => v.default).map(([k, v]) => [k, v.default!]),
      );
      setValues({ ...defaults, ...JSON.parse(localStorage.getItem(VALUES_KEY) ?? "{}") });
      setMine(JSON.parse(localStorage.getItem(MINE_KEY) ?? "[]"));
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(VALUES_KEY, JSON.stringify(values));
      localStorage.setItem(MINE_KEY, JSON.stringify(mine));
    } catch {}
  }, [values, mine]);

  const all: Template[] = useMemo(
    () => [
      ...templates,
      ...mine.map((m) => ({ id: m.id, category: "mine" as const, title: m.title, description: "Saved by you", body: m.body })),
    ],
    [templates, mine],
  );
  const allCategories = useMemo(() => [...categories, MINE_CATEGORY], [categories]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter(
      (t) =>
        (category === "all" || t.category === category) &&
        (!q || `${t.title} ${t.description} ${t.body}`.toLowerCase().includes(q)),
    );
  }, [all, category, query]);

  const selected = all.find((t) => t.id === selectedId) ?? null;
  const vars = selected ? templateVariables(selected.body) : [];
  const filled = selected ? fillTemplate(selected.body, values) : "";
  const missing = vars.filter((v) => !values[v]?.trim());

  function saveMine() {
    const title = newName.trim() || `My template ${mine.length + 1}`;
    const item = { id: `mine-${Date.now()}`, title, body: currentText.trim() };
    setMine((m) => [...m, item]);
    setNewName("");
    setSelectedId(item.id);
  }

  const height = variant === "page" ? "md:h-[calc(100vh-14rem)] md:min-h-[560px]" : "md:h-[70vh]";

  return (
    <div className={`flex flex-col md:grid md:grid-cols-[200px_minmax(0,300px)_minmax(0,1fr)] ${height}`}>
      {/* Categories */}
      <nav
        className={`flex gap-1.5 overflow-x-auto border-b border-neutral-200 p-3 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r dark:border-neutral-800 ${
          selected ? "hidden md:flex" : ""
        }`}
      >
        <CategoryButton on={category === "all"} onClick={() => setCategory("all")} count={all.length}>
          All templates
        </CategoryButton>
        {allCategories.map((c) => (
          <CategoryButton
            key={c.id}
            on={category === c.id}
            onClick={() => setCategory(c.id)}
            count={all.filter((t) => t.category === c.id).length}
          >
            {c.title}
          </CategoryButton>
        ))}
      </nav>

      {/* List */}
      <div
        className={`flex min-h-0 flex-col border-neutral-200 md:border-r dark:border-neutral-800 ${selected ? "hidden md:flex" : ""}`}
      >
        <div className="p-3">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400">
              <SearchIcon />
            </span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search templates"
              className="w-full rounded-lg border border-neutral-200 bg-neutral-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-950"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {category === "mine" && currentText.trim() && (
            <div className="mb-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-3 dark:border-emerald-500/40 dark:bg-emerald-500/5">
              <p className="text-sm font-medium">Save your current message</p>
              <p className="mb-2 text-xs text-neutral-500">Reuse it later from “My templates”.</p>
              <div className="flex gap-2">
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveMine()}
                  placeholder="Template name"
                  className="min-w-0 flex-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-emerald-500 dark:border-neutral-700 dark:bg-neutral-900"
                />
                <button onClick={saveMine} className="rounded-md bg-emerald-600 px-3 text-sm font-medium text-white hover:bg-emerald-700">
                  Save
                </button>
              </div>
            </div>
          )}

          {list.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-neutral-500">
              {category === "mine"
                ? "No saved templates yet. Write a message in the checker, then save it here."
                : "No templates match your search."}
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {list.map((t) => (
                <li key={t.id}>
                  <button
                    onClick={() => setSelectedId(t.id)}
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition ${
                      selectedId === t.id
                        ? "bg-emerald-50 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10 dark:ring-emerald-500/30"
                        : "hover:bg-neutral-50 dark:hover:bg-neutral-800/60"
                    }`}
                  >
                    <span className="block text-sm font-medium">{t.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-neutral-500">{t.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Preview */}
      <div className={`min-h-0 flex-col ${selected ? "flex" : "hidden md:flex"}`}>
        {!selected ? (
          <div className="grid flex-1 place-items-center p-8 text-center">
            <div>
              <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-neutral-100 text-neutral-400 dark:bg-neutral-800">
                <DocIcon />
              </div>
              <p className="text-sm font-medium">Pick a template</p>
              <p className="mt-1 max-w-[260px] text-sm text-neutral-500">
                Every template is checked against Fiverr&apos;s rules. Fill in the blanks and use it.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
              <button
                onClick={() => setSelectedId(null)}
                className="-ml-1 grid h-8 w-8 place-items-center rounded-md text-neutral-500 hover:bg-neutral-100 md:hidden dark:hover:bg-neutral-800"
                aria-label="Back to templates"
              >
                <BackIcon />
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{selected.title}</p>
                <p className="truncate text-xs text-neutral-500">{selected.description}</p>
              </div>
              {selected.category === "mine" && (
                <button
                  onClick={() => {
                    setMine((m) => m.filter((x) => x.id !== selected.id));
                    setSelectedId(null);
                  }}
                  className="rounded-md px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10"
                >
                  Delete
                </button>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {vars.length > 0 && (
                <div className="mb-4 grid gap-3 sm:grid-cols-2">
                  {vars.map((v) => (
                    <label key={v} className="block">
                      <span className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-400">{variableLabel(v)}</span>
                      <input
                        value={values[v] ?? ""}
                        onChange={(e) => setValues((x) => ({ ...x, [v]: e.target.value }))}
                        placeholder={VARIABLES[v]?.example ?? ""}
                        className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-950"
                      />
                    </label>
                  ))}
                </div>
              )}

              <div className="whitespace-pre-wrap rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-[14px] leading-6 dark:border-neutral-800 dark:bg-neutral-950">
                <Preview body={selected.body} values={values} />
              </div>
            </div>

            <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-neutral-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900">
              <span className="mr-auto text-xs text-neutral-500">
                {missing.length ? `${missing.length} blank${missing.length > 1 ? "s" : ""} left to fill` : "Ready to send"}
              </span>
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(filled);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  } catch {}
                }}
                className="rounded-lg px-3 py-2 text-sm font-medium text-neutral-700 ring-1 ring-inset ring-neutral-200 hover:bg-neutral-50 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800"
              >
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                onClick={() => onUse(filled)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700"
              >
                {useLabel}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Preview({ body, values }: { body: string; values: Record<string, string> }) {
  const parts = body.split(/(\{\{\s*\w+\s*\}\})/g);
  return (
    <>
      {parts.map((p, i) => {
        const m = p.match(/^\{\{\s*(\w+)\s*\}\}$/);
        if (!m) return <span key={i}>{p}</span>;
        const v = values[m[1]]?.trim();
        return v ? (
          <span key={i} className="rounded bg-emerald-100 px-0.5 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
            {v}
          </span>
        ) : (
          <span
            key={i}
            className="rounded bg-violet-100 px-1 text-[13px] font-medium text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
          >
            {variableLabel(m[1])}
          </span>
        );
      })}
    </>
  );
}

function CategoryButton({
  on,
  onClick,
  count,
  children,
}: {
  on: boolean;
  onClick: () => void;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-left text-sm transition md:py-2 ${
        on
          ? "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
          : "text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
      }`}
    >
      <span className="whitespace-nowrap">{children}</span>
      <span className="text-xs tabular-nums opacity-60">{count}</span>
    </button>
  );
}

const I = (d: React.ReactNode, size = 16) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {d}
  </svg>
);
const SearchIcon = () => I(<><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></>, 15);
const BackIcon = () => I(<path d="m15 18-6-6 6-6" />);
const DocIcon = () => I(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>, 20);
