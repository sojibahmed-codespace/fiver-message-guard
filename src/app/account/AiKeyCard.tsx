"use client";

import { useState, useTransition } from "react";
import { ConfirmForm, PasswordInput } from "@/components/admin/ui";
import { buttonCls, inputCls } from "@/components/admin/styles";
import {
  loadUserKeyModels,
  removeUserKeyAction,
  saveUserKeyAction,
  testUserKey,
  updateUserKeyAction,
  type KeyActionResult,
  type ModelsResult,
} from "./ai-key-actions";

/** What the page may show about a saved key (never the key itself). */
export interface SavedKeyView {
  provider: "gemini" | "openai-compatible";
  model: string;
  baseUrl: string | null;
  last4: string;
  enabled: boolean;
  fallbackToSite: boolean;
  lastUsedAt: string | null;
  lastError: string | null;
  readable: boolean;
}

interface Usage {
  requests: number;
  tokens: number;
}

type Model = { id: string; label: string };

const PROVIDERS = [
  { id: "gemini", label: "Google Gemini (free key)" },
  { id: "openai-compatible", label: "Other (OpenAI-compatible)" },
] as const;

function timeAgo(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} ${h === 1 ? "hour" : "hours"} ago`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? "day" : "days"} ago`;
}

const fmt = (n: number) => n.toLocaleString("en-US");

function Message({ result }: { result: { ok: boolean; text: string } | null }) {
  if (!result) return null;
  return (
    <p
      role={result.ok ? "status" : "alert"}
      className={`rounded-lg px-3 py-2 text-[13px] leading-5 ${
        result.ok
          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"
          : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300"
      }`}
    >
      {result.text}
    </p>
  );
}

function Switch({ checked, disabled, onChange, title, hint }: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; title: string; hint: string }) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "cursor-wait opacity-70" : "cursor-pointer"}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className={`relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500/40 ${
          checked ? "bg-emerald-600" : "bg-neutral-300 dark:bg-neutral-700"
        }`}
      >
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[18px]" : "left-0.5"}`} />
      </span>
      <span>
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-neutral-500">{hint}</span>
      </span>
    </label>
  );
}

/** Adding (or replacing) a key: provider, key, Test → model, Save. */
function AddKeyForm({ onCancel }: { onCancel?: () => void }) {
  const [provider, setProvider] = useState<"gemini" | "openai-compatible">("gemini");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [models, setModels] = useState<Model[] | null>(null);
  const [model, setModel] = useState("");
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  /** Any change to what was tested means it must be tested again before saving. */
  const reset = () => {
    setModels(null);
    setModel("");
    setResult(null);
  };

  const test = () =>
    start(async () => {
      const r: ModelsResult = await testUserKey({ provider, apiKey, baseUrl });
      if (r.ok) {
        setModels(r.models);
        setModel(r.defaultModel);
        setResult({ ok: true, text: r.message });
      } else {
        setModels(null);
        setResult({ ok: false, text: r.error });
      }
    });

  const save = () =>
    start(async () => {
      const r: KeyActionResult = await saveUserKeyAction({ provider, apiKey, baseUrl, model });
      setResult(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
      if (r.ok) setApiKey("");
    });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (models) save();
        else test();
      }}
    >
      {provider === "gemini" && (
        <p className="rounded-lg bg-neutral-50 px-3 py-2.5 text-[13px] leading-5 text-neutral-700 dark:bg-neutral-800/60 dark:text-neutral-300">
          Get a free Gemini key:{" "}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-emerald-700 underline underline-offset-2 dark:text-emerald-400"
          >
            aistudio.google.com
          </a>{" "}
          → Get API key → Create → copy.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Provider
          <select
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value as typeof provider);
              reset();
            }}
            className={inputCls}
          >
            {PROVIDERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        {provider === "openai-compatible" && (
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Base URL
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => {
                setBaseUrl(e.target.value);
                reset();
              }}
              placeholder="https://api.groq.com/openai/v1"
              required
              className={inputCls}
            />
          </label>
        )}
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        API key
        <PasswordInput
          value={apiKey}
          onChange={(e) => {
            setApiKey(e.target.value);
            reset();
          }}
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste your key"
          required
        />
      </label>

      {models && (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Model
          <select value={model} onChange={(e) => setModel(e.target.value)} className={inputCls}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label === m.id ? m.id : `${m.label} (${m.id})`}
              </option>
            ))}
          </select>
        </label>
      )}

      <Message result={result} />

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={test} disabled={pending || !apiKey.trim()} className={buttonCls("secondary")}>
          {pending && !models ? "Testing…" : "Test"}
        </button>
        <button type="submit" disabled={pending || !models || !model} className={buttonCls("primary")} title={models ? undefined : "Test the key first"}>
          {pending && models ? "Saving…" : "Save"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={buttonCls("ghost")}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/** A saved key: status, model, switches, replace and remove. */
function SavedKey({ saved, usage }: { saved: SavedKeyView; usage: { today: Usage; month: Usage } }) {
  const [replacing, setReplacing] = useState(false);
  const [models, setModels] = useState<Model[] | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<KeyActionResult>) =>
    start(async () => {
      const r = await fn();
      setResult(r.ok ? { ok: true, text: r.message } : { ok: false, text: r.error });
    });

  const loadModels = () =>
    start(async () => {
      const r = await loadUserKeyModels();
      if (r.ok) setModels(r.models);
      else setResult({ ok: false, text: r.error });
    });

  if (replacing) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">Add a new key. It replaces your saved key ••••{saved.last4}.</p>
        <AddKeyForm onCancel={() => setReplacing(false)} />
      </div>
    );
  }

  const modelList = models ?? [{ id: saved.model, label: saved.model }];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm">
          <span className={saved.enabled && saved.readable ? "font-medium text-emerald-700 dark:text-emerald-400" : "font-medium text-neutral-600 dark:text-neutral-400"}>
            {saved.enabled && saved.readable ? "Using your key" : "Saved key (not in use)"}
          </span>{" "}
          <span className="font-mono">••••{saved.last4}</span>
          <span className="text-neutral-500">
            {" · "}model {saved.model}
            {saved.lastUsedAt ? ` · last used ${timeAgo(saved.lastUsedAt)}` : " · not used yet"}
          </span>
        </p>
        {saved.provider === "openai-compatible" && saved.baseUrl && <p className="truncate text-xs text-neutral-500">{saved.baseUrl}</p>}
        {!saved.readable && (
          <p className="text-[13px] text-amber-700 dark:text-amber-400">Your saved key can&apos;t be read any more (the site&apos;s settings changed). Please add it again.</p>
        )}
        {saved.lastError && <p className="text-[13px] text-red-600 dark:text-red-400">Last error: {saved.lastError}</p>}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm font-medium">
          Model
          <select
            value={saved.model}
            disabled={pending || !models}
            onChange={(e) => run(() => updateUserKeyAction({ model: e.target.value }))}
            className={inputCls}
          >
            {!modelList.some((m) => m.id === saved.model) && <option value={saved.model}>{saved.model}</option>}
            {modelList.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label === m.id ? m.id : `${m.label} (${m.id})`}
              </option>
            ))}
          </select>
        </label>
        {!models && saved.readable && (
          <button type="button" onClick={loadModels} disabled={pending} className={buttonCls("secondary")}>
            Change model
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <Switch
          checked={saved.enabled}
          disabled={pending}
          onChange={(v) => run(() => updateUserKeyAction({ enabled: v }))}
          title="Use my key"
          hint="When off, AI uses the site AI with its daily limit."
        />
        <Switch
          checked={saved.fallbackToSite}
          disabled={pending}
          onChange={(v) => run(() => updateUserKeyAction({ fallbackToSite: v }))}
          title="Use the site AI when my key fails"
          hint="Tries the site AI once (with its daily limit) when your key is rejected or out of quota."
        />
      </div>

      <Message result={result} />

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-lg bg-neutral-50 px-3 py-2.5 text-[13px] dark:bg-neutral-800/60">
        <dt className="text-neutral-500">Your key today</dt>
        <dd className="tabular-nums">
          {fmt(usage.today.requests)} {usage.today.requests === 1 ? "request" : "requests"} · {fmt(usage.today.tokens)} tokens
        </dd>
        <dt className="text-neutral-500">This month</dt>
        <dd className="tabular-nums">
          {fmt(usage.month.requests)} {usage.month.requests === 1 ? "request" : "requests"} · {fmt(usage.month.tokens)} tokens
        </dd>
      </dl>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setReplacing(true)} className={buttonCls("secondary")}>
          Replace key
        </button>
        <ConfirmForm action={removeUserKeyAction} message="Remove your AI key? AI goes back to the site AI with its daily limit." fields={{}}>
          <button className={buttonCls("danger")}>Remove key</button>
        </ConfirmForm>
      </div>
    </div>
  );
}

export default function AiKeyCard({ saved, usage }: { saved: SavedKeyView | null; usage: { today: Usage; month: Usage } }) {
  return (
    <section id="ai-key" className="scroll-mt-6 rounded-[20px] bg-white p-5 shadow-[0_10px_40px_-12px_rgba(0,0,0,0.18)] ring-1 ring-black/[0.04] sm:p-6 dark:bg-neutral-900 dark:ring-white/10">
      <h2 className="text-lg font-bold tracking-tight">Your AI key</h2>
      <p className="mb-4 mt-1 text-xs text-neutral-500">
        Use your own free AI key for “Polish with AI” and the reply assistant, without the site&apos;s daily limit.
      </p>
      {saved ? <SavedKey saved={saved} usage={usage} /> : <AddKeyForm />}
      <p className="mt-4 border-t border-neutral-200 pt-3 text-[11px] leading-4 text-neutral-500 dark:border-neutral-800">
        Your key is stored encrypted and is only used for your requests. We never show it again.
      </p>
    </section>
  );
}
