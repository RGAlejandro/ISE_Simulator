"use client";

import { useContext } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { ReadOnlyContext } from "@/components/dashboard/exam-plan-card";
import type { SprintBlock as SprintBlockKey, SprintItem } from "@/lib/exam-sprint";
import { cn } from "@/lib/utils";

const DAY_MS = 86_400_000;

/** One task of the exam plan: a box ticked from the learner's own activity. */
export function SprintItemRow({ item, label }: { item: SprintItem; label: string }) {
  const readOnly = useContext(ReadOnlyContext);
  const body = (
    <>
      <span
        aria-hidden
        className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-[4px] border-2", item.done ? "border-ink bg-ink text-paper" : "border-ink-soft/50")}
      >
        {item.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </span>
      <span className={cn("text-sm text-ink decoration-marker decoration-2 underline-offset-4 group-hover:underline", item.done && "text-ink-soft line-through decoration-ink-soft/50")}>
        {label}
      </span>
    </>
  );
  return (
    <li>
      {readOnly ? <span className="flex items-start gap-3 py-2.5">{body}</span> : <Link href={item.href} className="group flex items-start gap-3 py-2.5">{body}</Link>}
    </li>
  );
}

export function SprintBlock({ title, when, children }: { title: string; when: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div>
        <p className="font-display text-lg font-semibold text-ink">{title}</p>
        <p className="text-xs uppercase tracking-[0.12em] text-ink-soft first-letter:uppercase">{when}</p>
      </div>
      {children}
    </div>
  );
}

/** The dated blocks of the exam plan: the rehearsal week and the eve (the exam day has its own steps). */
export function SprintChecklist({ items, examDate, className }: { items: SprintItem[]; examDate: string; className?: string }) {
  const { dict, t, locale } = useI18n();
  const s = dict.sprint;
  const examDay = new Date(`${examDate}T00:00:00`);
  const eve = new Date(examDay.getTime() - DAY_MS);
  const fmt = (d: Date, withWeekday = true) =>
    d.toLocaleDateString(locale, withWeekday ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "long" });
  const list = (block: SprintBlockKey) => (
    <ul className="divide-y divide-rule border-y border-rule">
      {items.filter((i) => i.block === block).map((i) => <SprintItemRow key={i.task} item={i} label={s.task[i.task]} />)}
    </ul>
  );
  return (
    <div className={cn("grid gap-10 md:grid-cols-2", className)}>
      <SprintBlock title={s.blockRehearsal} when={t("sprint.blockRehearsalWhen", { date: fmt(eve, false) })}>{list("rehearsal")}</SprintBlock>
      <SprintBlock title={s.blockEve} when={fmt(eve)}>
        {list("eve")}
        <p className="pt-1 text-xs text-ink-soft">{s.eveNote}</p>
      </SprintBlock>
    </div>
  );
}
