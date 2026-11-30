"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n/language-provider";
import { InkLink, Ledger, LedgerRow, NotebookHeader, NotebookPage, Section } from "@/components/notebook/notebook";
import { ProGate } from "@/components/notebook/pro-gate";
import { ProgressTabs } from "@/components/readiness/progress-tabs";
import { CriteriaEvolution, ErrorAnalysis, PointList, ReportSkeleton, ReportView } from "@/components/diagnosis/diagnosis-parts";
import { cn } from "@/lib/utils";
import type { LearnerProfile, LearnerReport } from "@/lib/learner-profile";

export interface SavedReport {
  content: LearnerReport;
  createdAt: string;
  evidence: number;
  locale: string;
  level: string | null;
}

export function DiagnosisClient({ profile, report: initialReport, isPro, levelLabel, minEvidence }: {
  profile: LearnerProfile;
  report: SavedReport | null;
  isPro: boolean;
  levelLabel: string | null;
  minEvidence: number;
}) {
  const { dict, t, locale } = useI18n();
  const d = dict.diagnosis;
  const [report, setReport] = useState(initialReport);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const write = async () => {
    if (writing) return;
    setWriting(true);
    setError(null);
    try {
      const res = await fetch("/api/diagnosis/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.report) {
        throw new Error(d.reportErrors[data.code as keyof typeof d.reportErrors] ?? d.reportErrors.generate);
      }
      setReport({ content: data.report, createdAt: data.createdAt, evidence: data.evidence, locale: data.locale, level: data.level });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : d.reportErrors.generate);
    } finally {
      setWriting(false);
    }
  };

  const { evidence, errors, vocabulary } = profile;
  const hasAnything = evidence > 0 || errors.texts > 0;
  const newAttempts = report ? Math.max(0, evidence - report.evidence) : 0;
  const staleNote = !report ? null
    : report.locale !== locale ? d.reportOtherLanguage
    : report.level !== profile.level ? d.reportOtherLevel
    : newAttempts === 1 ? d.reportStaleOne
    : newAttempts > 1 ? t("diagnosis.reportStale", { n: newAttempts })
    : null;
  const day = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long" });

  let reportBody: React.ReactNode;
  if (!isPro) {
    reportBody = (
      <ProGate isPro={false} title={d.reportLockedTitle} body={d.reportLockedBody} cta={dict.readiness.upgrade}>
        <ReportSkeleton />
      </ProGate>
    );
  } else if (writing) {
    reportBody = (
      <div role="status" aria-live="polite" className="flex max-w-2xl items-start gap-4 border-l-2 border-marker py-2 pl-4">
        <Loader2 className="mt-1 h-5 w-5 shrink-0 animate-spin text-ink-soft" aria-hidden />
        <div>
          <p className="font-display text-lg font-semibold text-ink">{t("diagnosis.reportWriting", { n: evidence })}</p>
          <p className="text-sm text-ink-soft">{d.reportWritingHint}</p>
        </div>
      </div>
    );
  } else if (report) {
    reportBody = (
      <div className="space-y-6">
        {staleNote && evidence >= minEvidence && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-l-2 border-pen pl-3 text-sm text-ink">
            <span>{staleNote}</span>
            <Button size="sm" variant="outline" onClick={write} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> {d.reportUpdate}
            </Button>
          </div>
        )}
        <ReportView report={report.content} />
      </div>
    );
  } else if (evidence < minEvidence) {
    reportBody = (
      <div className="max-w-2xl space-y-3">
        <p className="text-[15px] leading-relaxed text-ink-soft">{t("diagnosis.reportNeedEvidence", { n: minEvidence })}</p>
        <InkLink href="/practice">{d.emptyCta}</InkLink>
      </div>
    );
  } else {
    reportBody = (
      <div className="max-w-2xl space-y-4">
        <p className="text-[15px] leading-relaxed text-ink">{d.reportIntro}</p>
        <Button onClick={write} className="gap-1.5">
          <Sparkles className="h-4 w-4" aria-hidden /> {d.reportGenerate}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-paper">
      <NotebookPage className="pb-16">
        <ProgressTabs active="diagnosis" />
        <NotebookHeader
          eyebrow={levelLabel ?? undefined}
          title={<>{d.title} <span className="marker-underline italic">{d.titleAccent}</span></>}
          subtitle={!hasAnything ? undefined : evidence === 0 ? d.subtitleWriting : evidence === 1 ? d.subtitleOne : t("diagnosis.subtitle", { n: evidence })}
        />

        {!hasAnything ? (
          <div className="max-w-2xl space-y-3">
            <p className="font-display text-xl font-semibold text-ink">{d.emptyTitle}</p>
            <p className="text-[15px] leading-relaxed text-ink-soft">{d.emptyBody}</p>
            <Button asChild>
              <Link href="/practice">{d.emptyCta}</Link>
            </Button>
          </div>
        ) : (
          <>
            <Section
              n={1}
              title={d.reportTitle}
              eyebrow={isPro && report && !writing ? t("diagnosis.reportMeta", { date: day(report.createdAt), n: report.evidence }) : undefined}
            >
              {reportBody}
              {error && (
                <p role="alert" className="mt-4 flex items-center gap-1.5 text-sm text-pen">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden /> {error}
                </p>
              )}
            </Section>

            <Section n={2} title={d.pointsTitle}>
              <div className="grid gap-10 md:grid-cols-2">
                <PointList title={d.strengthsTitle} points={profile.strengths} tone="strength" empty={d.strengthsEmpty} target={profile.goal.target} />
                <PointList title={d.weaknessesTitle} points={profile.weaknesses} tone="weakness" empty={d.weaknessesEmpty} target={profile.goal.target} />
              </div>
            </Section>

            <Section
              n={3}
              title={d.errorsTitle}
              eyebrow={errors.texts > 0 ? t("diagnosis.errorsEyebrow", { texts: errors.texts, words: errors.words.toLocaleString(locale) }) : undefined}
            >
              {errors.texts === 0 ? (
                <div className="max-w-2xl space-y-3">
                  <p className="text-[15px] leading-relaxed text-ink-soft">{d.errorsEmpty}</p>
                  <InkLink href="/writing">{d.errorsEmptyCta}</InkLink>
                </div>
              ) : (
                <ErrorAnalysis errors={errors} lessons={profile.lessons} />
              )}
            </Section>

            <Section n={4} title={d.criteriaTitle}>
              {profile.criteria.length === 0 ? (
                <p className="text-sm text-ink-soft">{d.criteriaEmpty}</p>
              ) : (
                <ProGate isPro={isPro} title={d.criteriaLockedTitle} body={d.criteriaLockedBody} cta={dict.readiness.upgrade}>
                  {/* Room for the upgrade card over a short list. */}
                  <div className={cn(!isPro && "min-h-[22rem]")}>
                    <CriteriaEvolution criteria={profile.criteria} />
                  </div>
                </ProGate>
              )}
            </Section>

            {vocabulary.saved > 0 && (
              <Section n={5} title={d.vocabTitle} action={<InkLink href="/vocabulary/review">{d.vocabCta}</InkLink>}>
                <div className="grid gap-10 md:grid-cols-[18rem_minmax(0,1fr)]">
                  <Ledger>
                    <LedgerRow label={d.vocabSaved} value={vocabulary.saved} />
                    <LedgerRow label={d.vocabLearned} value={vocabulary.learned} />
                  </Ledger>
                  {vocabulary.struggling.length > 0 && (
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{d.vocabStruggling}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {vocabulary.struggling.map((w) => (
                          <span key={w} className="rounded-full border border-pen/30 bg-pen/5 px-3 py-1 text-sm text-ink">{w}</span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </Section>
            )}
          </>
        )}
      </NotebookPage>
    </div>
  );
}
