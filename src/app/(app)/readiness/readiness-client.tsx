"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n/language-provider";
import { ActionList, Methodology, OutOfScopeNote, ReadinessHero, SkillMeters, WeakestCriteria } from "@/components/readiness/readiness-parts";
import { ProgressTabs } from "@/components/readiness/progress-tabs";
import { TrajectoryChart } from "@/components/readiness/trajectory-chart";
import { NotebookHeader, NotebookPage, PenNote, Section } from "@/components/notebook/notebook";
import { ProGate } from "@/components/notebook/pro-gate";
import type { ReadinessReport } from "@/lib/readiness";

interface Props {
  levelLabel: string | null;
  report: ReadinessReport | null;
  isPro: boolean;
}

export function ReadinessClient({ levelLabel, report, isPro }: Props) {
  const { dict, t } = useI18n();
  const r = dict.readiness;
  const limiting = report?.overall.limitingSkill;

  return (
    <div className="flex-1 bg-paper">
      <NotebookPage className="pb-16">
        <ProgressTabs active="readiness" />
        <NotebookHeader
          eyebrow={levelLabel ?? undefined}
          title={<>{r.title} <span className="marker-underline italic">{r.titleAccent}</span></>}
          subtitle={levelLabel ? t("readiness.subtitle", { level: levelLabel }) : r.noLevel}
        />

        {!report ? (
          <Button asChild>
            <Link href="/dashboard">{r.setGoal}</Link>
          </Button>
        ) : (
          <>
            <Section n={1} title={dict.dashboard.nb.readiness}>
              <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
                <ReadinessHero report={report} />
                <div className="space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{r.actionsTitle}</p>
                  <ActionList actions={report.actions} target={report.focus.target} />
                </div>
              </div>
            </Section>

            <ProGate isPro={isPro} title={r.lockedTitle} body={r.lockedBody} cta={r.upgrade}>
              <Section n={2} title={r.skillsTitle}>
                <p className="-mt-3 mb-2 max-w-2xl text-sm text-ink-soft">{r.skillsSubtitle}</p>
                <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
                  <div>
                    <SkillMeters skills={report.skills} />
                    <OutOfScopeNote report={report} className="mt-4" />
                    {limiting && report.overall.band !== "distinction" && (
                      <PenNote className="mt-4">{dict.dashboard.nb.priority}: {r.skill[limiting]}</PenNote>
                    )}
                  </div>
                  <div className="space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{r.criteriaTitle}</p>
                    <WeakestCriteria items={report.weakestCriteria} />
                  </div>
                </div>
              </Section>
              <Section n={3} title={r.trajectoryTitle}>
                <p className="-mt-3 mb-4 max-w-2xl text-sm text-ink-soft">{r.trajectorySubtitle}</p>
                <TrajectoryChart points={report.trajectory} examDate={report.projection.examDate} readyBy={report.projection.readyBy} />
              </Section>
            </ProGate>

            <Methodology />
          </>
        )}
      </NotebookPage>
    </div>
  );
}
