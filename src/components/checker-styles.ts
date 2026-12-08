import type { Severity } from "@/lib/rules";

/** Colors for each kind of issue in the checker (shared by the checker and its lazy-loaded panels). */
export type Tone = Severity | "writing";

export const TONE: Record<Tone, { label: string; mark: string; markActive: string; pill: string; num: string; dot: string }> = {
  high: {
    label: "High",
    mark: "bg-red-500/15 shadow-[inset_0_-2px_0_0_rgb(239_68_68)]",
    markActive: "bg-red-500/30 shadow-[inset_0_-2px_0_0_rgb(239_68_68),0_0_0_2px_rgb(239_68_68/0.5)]",
    pill: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30",
    num: "bg-red-500 text-white",
    dot: "bg-red-500",
  },
  medium: {
    label: "Medium",
    mark: "bg-amber-400/20 shadow-[inset_0_-2px_0_0_rgb(245_158_11)]",
    markActive: "bg-amber-400/40 shadow-[inset_0_-2px_0_0_rgb(245_158_11),0_0_0_2px_rgb(245_158_11/0.5)]",
    pill: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30",
    num: "bg-amber-500 text-white",
    dot: "bg-amber-500",
  },
  low: {
    label: "Low",
    mark: "bg-sky-400/15 shadow-[inset_0_-2px_0_0_rgb(56_189_248)]",
    markActive: "bg-sky-400/35 shadow-[inset_0_-2px_0_0_rgb(56_189_248),0_0_0_2px_rgb(56_189_248/0.5)]",
    pill: "bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30",
    num: "bg-sky-500 text-white",
    dot: "bg-sky-500",
  },
  writing: {
    label: "Writing",
    mark: "shadow-[inset_0_-2px_0_0_rgb(139_92_246)]",
    markActive: "bg-violet-500/20 shadow-[inset_0_-2px_0_0_rgb(139_92_246),0_0_0_2px_rgb(139_92_246/0.45)]",
    pill: "bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30",
    num: "bg-violet-500 text-white",
    dot: "bg-violet-500",
  },
};
