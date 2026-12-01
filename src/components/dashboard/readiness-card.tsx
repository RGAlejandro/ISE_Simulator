"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { BandChip, OutOfScopeNote, ReadinessHero, heroLabel } from "@/components/readiness/readiness-parts";
import { InkBar, PenNote } from "@/components/notebook/notebook";
import { PASS, TARGET_SCORE, type ReadinessReport } from "@/lib/readiness";

/**
 * The Readiness Score in one line for the learner's dashboard: the chance,
 * what limits it and a way to the full report in My progress.
 */
export function ReadinessLine({ report }: { report: ReadinessReport }) {
  const { dict, t } = useI18n();
  const nb = dict.dashboard.nb;
  const limiting = report.overall.band !== "distinction" ? report.overall.limitingSkill : null;
  return (
    <Link
      href="/readiness"
      className="group mb-8 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-y border-rule py-3"
    >
      <span className="font-display text-3xl font-semibold leading-none tabular-nums text-ink">
        <span className="marker-underline">{Math.round(report.overall.pPass * 100)}</span>
        <span className="text-lg font-medium text-ink-soft">%</span>
      </span>
      <span className="text-sm text-ink-soft">{heroLabel(report, dict, t)}</span>
      {limiting && (
        <span className="text-sm text-ink">
          <span aria-hidden className="mr-3 hidden text-rule sm:inline">·</span>
          {t("dashboard.nb.priorityLine", { skill: dict.readiness.skill[limiting] })}
        </span>
      )}
      <span className="ml-auto inline-flex items-center gap-1.5 text-sm font-medium text-ink underline decoration-rule decoration-2 underline-offset-4 group-hover:decoration-marker">
        {nb.whyLink}
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </Link>
  );
}

/** Full summary of the Trinity Readiness Score (admin's learner profile): headline chance + the skills. */
export function ReadinessCard({ report }: { report: ReadinessReport }) {
  const { dict } = useI18n();
  const r = dict.readiness;
  const limiting = report.overall.limitingSkill;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <ReadinessHero report={report} compact />
      <ul className="space-y-3.5">
        {report.skills.map((s) => (
          <li key={s.skill} className="space-y-1.5">
            <div className="flex items-baseline gap-3">
              <span className="w-20 shrink-0 text-sm font-medium text-ink">{r.skill[s.skill]}</span>
              <span className="font-display text-lg tabular-nums text-ink">{s.count > 0 ? Math.round(s.mean) : "—"}</span>
              <span className="ml-auto">{s.count > 0 ? <BandChip band={s.band} /> : <span className="text-xs text-ink-soft">{r.conf.none}</span>}</span>
            </div>
            <InkBar value={s.count > 0 ? s.mean : 0} mark={TARGET_SCORE[report.focus.target]} tone={s.count > 0 && s.mean < PASS ? "pen" : "ink"} />
            {s.skill === limiting && report.overall.band !== "distinction" && (
              <PenNote className="text-lg">{dict.dashboard.nb.priority}</PenNote>
            )}
          </li>
        ))}
        <li><OutOfScopeNote report={report} /></li>
      </ul>
    </div>
  );
}
