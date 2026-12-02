"use client";

import { Check, Minus } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { FREE_CHAT_DAILY_LIMIT, FREE_DAILY_LIMIT } from "@/lib/constants";
import { FREE_QUIZZES_PER_DAY } from "@/lib/quiz";
import { FREE_LESSONS_PER_DAY } from "@/lib/teacher";
import { cn } from "@/lib/utils";

type ValueKey = "readinessFree" | "readinessPro" | "tutorFree" | "tutorPro";
type Cell = { perDay: number } | "unlimited" | "yes" | "no" | { text: ValueKey };
type RowKey =
  | "written" | "oral" | "listening" | "writing" | "reading" | "translation" | "lessons" | "quiz"
  | "mockFeedback" | "oralFeedback" | "readiness" | "diagnosis" | "tutor" | "official" | "sheet" | "basics";

/** Free vs Pro, from the app's own limits (so the table can't drift from what the app does). */
export const PLAN_ROWS: { key: RowKey; free: Cell; pro: Cell }[] = [
  { key: "written", free: { perDay: FREE_DAILY_LIMIT.written }, pro: "unlimited" },
  { key: "oral", free: { perDay: FREE_DAILY_LIMIT.oral }, pro: "unlimited" },
  { key: "listening", free: { perDay: FREE_DAILY_LIMIT.listening }, pro: "unlimited" },
  { key: "writing", free: { perDay: FREE_DAILY_LIMIT.writing }, pro: "unlimited" },
  { key: "reading", free: { perDay: FREE_DAILY_LIMIT.reading }, pro: "unlimited" },
  { key: "translation", free: { perDay: FREE_DAILY_LIMIT.translation }, pro: "unlimited" },
  { key: "lessons", free: { perDay: FREE_LESSONS_PER_DAY }, pro: "unlimited" },
  { key: "quiz", free: { perDay: FREE_QUIZZES_PER_DAY }, pro: "unlimited" },
  { key: "tutor", free: { text: "tutorFree" }, pro: { text: "tutorPro" } },
  { key: "readiness", free: { text: "readinessFree" }, pro: { text: "readinessPro" } },
  { key: "mockFeedback", free: "no", pro: "yes" },
  { key: "oralFeedback", free: "no", pro: "yes" },
  { key: "diagnosis", free: "no", pro: "yes" },
  { key: "official", free: "no", pro: "yes" },
  { key: "sheet", free: "no", pro: "yes" },
  { key: "basics", free: "unlimited", pro: "unlimited" },
];

function Value({ cell, pro }: { cell: Cell; pro?: boolean }) {
  const { dict, t } = useI18n();
  const c = dict.pricing.compare;
  if (cell === "no") {
    return <span className="inline-flex items-center gap-1.5 text-ink-soft"><Minus className="h-4 w-4 shrink-0" aria-hidden /><span className="sr-only">{c.no}</span></span>;
  }
  if (cell === "yes") {
    return <span className="inline-flex items-center gap-1.5 font-medium text-ink"><Check className="h-4 w-4 shrink-0" aria-hidden />{c.yes}</span>;
  }
  if (cell === "unlimited") {
    return <span className={cn("inline-flex items-center gap-1.5", pro ? "font-semibold text-ink" : "text-ink")}>{pro && <Check className="h-4 w-4 shrink-0" aria-hidden />}{c.unlimited}</span>;
  }
  if ("perDay" in cell) return <span className="tabular-nums text-ink">{t("pricing.compare.perDay", { n: cell.perDay })}</span>;
  return <span className={cn("text-ink", pro && "font-medium")}>{t(`pricing.compare.values.${cell.text}`, { n: FREE_CHAT_DAILY_LIMIT })}</span>;
}

/** The two plans side by side, feature by feature. Stacks on a phone: the feature, then Free and Pro. */
export function PlanCompare() {
  const { dict } = useI18n();
  const c = dict.pricing.compare;
  return (
    <section id="compare" className="mt-14 scroll-mt-24" aria-labelledby="compare-title">
      <h2 id="compare-title" className="font-display text-2xl font-semibold text-ink">{c.title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{c.subtitle}</p>
      <div role="table" aria-labelledby="compare-title" className="mt-5 border-y-2 border-ink text-sm">
        <div role="row" className="grid grid-cols-2 border-b border-rule sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <span role="columnheader" className="hidden py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft sm:block">{c.feature}</span>
          <span role="columnheader" className="py-2.5 pr-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft sm:px-3">{c.free}</span>
          <span role="columnheader" className="bg-marker/20 px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{c.pro}</span>
        </div>
        {PLAN_ROWS.map((r) => (
          <div key={r.key} role="row" className="grid grid-cols-2 border-b border-rule last:border-0 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <span role="rowheader" className="col-span-2 pt-3 font-medium text-ink sm:col-span-1 sm:py-3 sm:pr-3">{c.rows[r.key]}</span>
            <span role="cell" className="py-2 pr-3 sm:px-3 sm:py-3"><Value cell={r.free} /></span>
            <span role="cell" className="bg-marker/20 px-3 py-2 sm:py-3"><Value cell={r.pro} pro /></span>
          </div>
        ))}
      </div>
    </section>
  );
}
