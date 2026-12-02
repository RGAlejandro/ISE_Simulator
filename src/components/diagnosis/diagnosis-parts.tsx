"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Check, Lightbulb, Loader2, Minus, Plus, TrendingDown, TrendingUp, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sparkline } from "@/components/admin/sparkline";
import { InkBar, InkLink, Ledger, LedgerRow } from "@/components/notebook/notebook";
import { useI18n } from "@/components/i18n/language-provider";
import { SKILL_HREF } from "@/components/readiness/readiness-parts";
import { LessonLoading, useStartLesson, useTagLabel } from "@/components/teacher/teacher-parts";
import { PASS, type TargetBandValue } from "@/lib/readiness";
import { isTeachable } from "@/lib/teacher";
import { cn } from "@/lib/utils";
import {
  REPORT_HREF,
  type CriterionTrend,
  type ErrorOverview,
  type LearnerReport,
  type LessonEffect,
  type ProfilePoint,
  type TagStatus,
} from "@/lib/learner-profile";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft";
/** % of a criterion's maximum from which a strength reads as Distinction rather than Merit. */
const DISTINCTION_CRITERION = 85;

// ─── Strengths and weaknesses ────────────────────────────────────────────────

function usePoint(target: TargetBandValue) {
  const { dict, t } = useI18n();
  const r = dict.readiness;
  const d = dict.diagnosis;
  const tagLabel = useTagLabel();
  const criterionName = (key?: string) => (key ? (r.criterion as Record<string, string>)[key] ?? key : "");

  const text = (p: ProfilePoint) => {
    const value = p.value ?? 0;
    const band =
      p.kind === "criterionStrong" ? (value >= DISTINCTION_CRITERION ? r.band.distinction : r.band.merit)
      : p.band ? r.band[p.band] : "";
    return t(`diagnosis.point.${p.kind}`, {
      skill: p.skill ? r.skill[p.skill] : "",
      criterion: criterionName(p.key),
      tag: p.tag ? tagLabel(p.tag) : "",
      value,
      delta: Math.abs(p.delta ?? 0),
      count: p.count ?? 0,
      texts: p.texts ?? 0,
      band,
      target: value < PASS ? r.band.pass : dict.goal.targets[target],
    });
  };

  /** Where to work on a weakness. */
  const action = (p: ProfilePoint): { href: string; label: string } | null => {
    if (p.tag) return { href: "/grammar", label: d.links.teacher };
    if (p.kind === "accuracyDown") return { href: REPORT_HREF.writing, label: d.links.writing };
    if (p.skill) return { href: SKILL_HREF[p.skill], label: r.actionCta[p.skill] };
    return null;
  };

  return { text, action };
}

export function PointList({ title, points, tone, empty, target }: {
  title: string;
  points: ProfilePoint[];
  tone: "strength" | "weakness";
  empty: string;
  target: TargetBandValue;
}) {
  const { text, action } = usePoint(target);
  return (
    <div>
      <p className={cn(eyebrow, "mb-3")}>{title}</p>
      {points.length === 0 ? (
        <p className="text-sm text-ink-soft">{empty}</p>
      ) : (
        <ul className="divide-y divide-rule border-y border-rule">
          {points.map((p, i) => {
            const go = tone === "weakness" ? action(p) : null;
            return (
              <li key={`${p.kind}-${i}`} className="flex gap-3 py-3">
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full",
                    tone === "strength" ? "bg-ink/10 text-ink" : "bg-pen/10 text-pen",
                  )}
                >
                  {tone === "strength" ? <Check className="h-3 w-3" strokeWidth={3} /> : <TriangleAlert className="h-3 w-3" />}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm leading-snug text-ink first-letter:uppercase">{text(p)}</p>
                  {go && <InkLink href={go.href} className="text-xs">{go.label}</InkLink>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ─── Errors ──────────────────────────────────────────────────────────────────

const STATUS_STYLE: Record<TagStatus, { cls: string; Icon: typeof Check }> = {
  fixed: { cls: "border-ink/40 text-ink", Icon: Check },
  improving: { cls: "border-ink/40 text-ink", Icon: TrendingDown },
  persistent: { cls: "border-pen/50 text-pen", Icon: Minus },
  worse: { cls: "border-pen/50 text-pen", Icon: TrendingUp },
  new: { cls: "border-pen/50 text-pen", Icon: Plus },
  single: { cls: "border-rule text-ink-soft", Icon: Minus },
};

function StatusChip({ status }: { status: TagStatus }) {
  const { dict } = useI18n();
  const { cls, Icon } = STATUS_STYLE[status];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-px font-mono text-[10px] font-bold uppercase tracking-[0.1em]", cls)}>
      <Icon className="h-3 w-3" aria-hidden />
      {dict.diagnosis.status[status]}
    </span>
  );
}

const TAGS_SHOWN = 6;

export function ErrorAnalysis({ errors, lessons }: { errors: ErrorOverview; lessons: LessonEffect[] }) {
  const { dict, t, locale } = useI18n();
  const d = dict.diagnosis;
  const label = useTagLabel();
  const { start, starting, startingLabel, error } = useStartLesson();
  const [all, setAll] = useState(false);
  const num = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 1 });
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
  const overall = errors.words ? (errors.errors / errors.words) * 100 : 0;
  const shown = all ? errors.tags : errors.tags.slice(0, TAGS_SHOWN);

  return (
    <div className="space-y-8">
      {startingLabel && <LessonLoading topic={startingLabel} />}
      <div className="grid gap-10 md:grid-cols-[18rem_minmax(0,1fr)]">
        <div>
          <p className={eyebrow}>{d.ratePer100}</p>
          <Ledger>
            {errors.rateBefore !== null && errors.rateRecent !== null ? (
              <>
                <LedgerRow label={d.rateBefore} value={num(errors.rateBefore)} />
                <LedgerRow label={d.rateNow} value={num(errors.rateRecent)} emphasis />
              </>
            ) : (
              <LedgerRow label={d.rateAll} value={num(overall)} emphasis />
            )}
          </Ledger>
        </div>
        <div>
          <p className={cn(eyebrow, "mb-3")}>{d.byCategory}</p>
          <ul className="space-y-2.5">
            {errors.categories.map((c) => (
              <li key={c.category} className="grid grid-cols-[7rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
                <span className="truncate text-ink">{dict.writing.categories[c.category]}</span>
                <InkBar value={c.share * 100} tone="pen" />
                <span className="text-right tabular-nums text-ink-soft">{Math.round(c.share * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {error && (
        <p className="flex items-center gap-1.5 text-sm text-pen" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </p>
      )}

      <ul className="divide-y divide-rule border-y border-rule">
        {shown.map((tg) => {
          const lesson = lessons.find((l) => l.tag === tg.tag);
          return (
            <li key={tg.tag} className="flex flex-col gap-3 py-4 sm:flex-row sm:gap-6">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="font-display text-lg font-semibold text-ink">{label(tg.tag)}</h3>
                  <StatusChip status={tg.status} />
                  <span className="text-sm tabular-nums text-ink-soft">
                    {tg.count === 1 ? d.errorCountOne : t("diagnosis.errorCount", { n: tg.count, texts: tg.texts })}
                    {" · "}
                    {t("diagnosis.lastSeen", { date: day(tg.lastSeen) })}
                  </span>
                </div>
                {tg.rateBefore !== null && tg.rateRecent !== null && (
                  <p className="text-xs tabular-nums text-ink-soft">{t("diagnosis.rateChange", { before: num(tg.rateBefore), now: num(tg.rateRecent) })}</p>
                )}
                {tg.examples.map((e, i) => (
                  <div key={i} className="text-sm">
                    <p>
                      <span className="text-pen line-through decoration-pen/70">{e.quote}</span>
                      <span className="text-ink-soft"> → </span>
                      <span className="font-medium text-ink">{e.correction}</span>
                    </p>
                    {e.explanation && <p className="text-xs leading-relaxed text-ink-soft">{e.explanation}</p>}
                  </div>
                ))}
                {lesson && (
                  <p className="text-xs text-ink-soft">
                    {lesson.textsSince === 0
                      ? t("diagnosis.lessonEffectNone", { date: day(lesson.date) })
                      : t("diagnosis.lessonEffect", { date: day(lesson.date), n: lesson.errorsSince, texts: lesson.textsSince })}
                  </p>
                )}
              </div>
              {isTeachable(tg.tag) && tg.status !== "fixed" && (
                <Button size="sm" variant="outline" onClick={() => start(tg.tag as Parameters<typeof start>[0])} disabled={starting !== null} className="shrink-0 self-start">
                  {starting === tg.tag ? <Loader2 className="h-4 w-4 animate-spin" /> : d.lesson}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {errors.tags.length > TAGS_SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="text-sm font-medium text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-marker">
          {all ? d.showLess : t("diagnosis.showAll", { n: errors.tags.length })}
        </button>
      )}
    </div>
  );
}

// ─── Criteria ────────────────────────────────────────────────────────────────

export function CriteriaEvolution({ criteria }: { criteria: CriterionTrend[] }) {
  const { dict, t } = useI18n();
  const r = dict.readiness;
  const d = dict.diagnosis;
  if (criteria.length === 0) return <p className="text-sm text-ink-soft">{d.criteriaEmpty}</p>;
  return (
    <div>
      <p className="-mt-2 mb-5 max-w-2xl text-sm text-ink-soft">{d.criteriaHint}</p>
      <ul className="space-y-6">
        {criteria.map((c) => (
          <li key={`${c.skill}:${c.key}`} className="grid items-center gap-x-8 gap-y-2 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 text-ink">
                  <span className="text-ink-soft">{r.skill[c.skill]} · </span>
                  {(r.criterion as Record<string, string>)[c.key] ?? c.key}
                </span>
                <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                  {c.delta !== null && c.delta !== 0 && (
                    <span className={cn("text-xs font-semibold", c.delta > 0 ? "text-ink" : "text-pen")}>
                      {c.delta > 0 ? "+" : "−"}{Math.abs(c.delta)}
                    </span>
                  )}
                  <span className="font-semibold text-ink">{c.value}%</span>
                </span>
              </div>
              <InkBar value={c.value} mark={PASS} tone={c.value < PASS ? "pen" : "ink"} />
              <p className="text-xs text-ink-soft">{t("diagnosis.samples", { n: c.count })}</p>
            </div>
            {c.series.length >= 2 && (
              <div className="text-ink" aria-hidden>
                <Sparkline data={c.series.map((v, i) => ({ label: String(i), value: v }))} height={36} stroke="currentColor" fill="transparent" />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── AI report ───────────────────────────────────────────────────────────────

export function ReportView({ report }: { report: LearnerReport }) {
  const { dict, t } = useI18n();
  const d = dict.diagnosis;
  return (
    <div className="space-y-8">
      <div className="max-w-3xl space-y-3">
        <p className="font-display text-2xl font-semibold leading-snug text-ink text-balance">
          <span className="marker-underline">{report.headline}</span>
        </p>
        <p className="text-[15px] leading-relaxed text-ink">{report.summary}</p>
      </div>

      <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div>
          <p className={cn(eyebrow, "mb-3")}>{d.reportStrengths}</p>
          <ul className="space-y-3">
            {report.strengths.map((s, i) => (
              <li key={i} className="flex gap-3">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink" strokeWidth={3} aria-hidden />
                <div>
                  <p className="text-sm font-semibold text-ink">{s.title}</p>
                  {s.evidence && <p className="text-sm leading-snug text-ink-soft">{s.evidence}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className={cn(eyebrow, "mb-3")}>{d.reportPriorities}</p>
          <ol className="divide-y divide-rule border-y border-rule">
            {report.priorities.map((p, i) => (
              <li key={i} className="flex gap-4 py-3.5">
                <span className="font-display text-2xl font-semibold leading-none text-pen tabular-nums">{i + 1}</span>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[15px] font-semibold text-ink">{p.title}</p>
                  {p.why && <p className="text-sm leading-snug text-ink-soft">{p.why}</p>}
                  <p className="text-sm leading-snug text-ink">{p.action}</p>
                  {p.link && <InkLink href={REPORT_HREF[p.link]} className="text-xs">{d.links[p.link]}</InkLink>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div>
        <p className={cn(eyebrow, "mb-3")}>{d.reportPlan}</p>
        <ul className="divide-y divide-rule border-y border-rule">
          {report.plan.map((p) => {
            const row = (
              <>
                <span className="w-14 shrink-0 text-xs font-semibold uppercase tracking-[0.1em] text-ink-soft">{t("diagnosis.reportDay", { n: p.day })}</span>
                <span className="min-w-0 flex-1 text-sm text-ink group-hover:underline decoration-marker decoration-2 underline-offset-4">{p.task}</span>
                <span className="shrink-0 text-xs tabular-nums text-ink-soft">{t("diagnosis.reportMinutes", { n: p.minutes })}</span>
              </>
            );
            return (
              <li key={p.day}>
                {p.link ? (
                  <Link href={REPORT_HREF[p.link]} className="group flex items-center gap-4 py-2.5">{row}</Link>
                ) : (
                  <div className="flex items-center gap-4 py-2.5">{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      {report.examTip && (
        <div className="flex max-w-3xl gap-3 border-l-2 border-marker pl-4">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden />
          <div>
            <p className={eyebrow}>{d.reportTip}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink">{report.examTip}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** The shape of a report, for the blurred Pro preview. */
export function ReportSkeleton() {
  const line = "h-3 rounded-full bg-ink/15";
  return (
    <div className="space-y-8" aria-hidden>
      <div className="max-w-3xl space-y-3">
        <div className="h-6 w-4/5 rounded-full bg-ink/20" />
        <div className={cn(line, "w-full")} />
        <div className={cn(line, "w-11/12")} />
        <div className={cn(line, "w-3/4")} />
      </div>
      <div className="grid gap-10 md:grid-cols-2">
        {[0, 1].map((col) => (
          <div key={col} className="space-y-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-2">
                <div className={cn(line, "w-1/2 bg-ink/25")} />
                <div className={cn(line, "w-full")} />
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="space-y-3">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => <div key={i} className={cn(line, i % 2 ? "w-4/5" : "w-11/12")} />)}
      </div>
    </div>
  );
}
