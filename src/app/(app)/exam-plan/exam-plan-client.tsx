"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, Lightbulb, Loader2, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n/language-provider";
import { InkLink, NotebookHeader, NotebookPage, Section } from "@/components/notebook/notebook";
import { useTagLabel } from "@/components/teacher/teacher-parts";
import { CheatSheetPdfButton } from "@/components/exam-plan/cheat-sheet-pdf";
import { SprintBlock, SprintChecklist } from "@/components/exam-plan/sprint-checklist";
import { MAX_TOPIC_CHARS, type ExamSheet } from "@/lib/exam-sprint";
import type { ExamSprint, SavedSheet } from "@/lib/exam-sprint-server";
import { cn } from "@/lib/utils";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft";

export function ExamPlanClient({ sprint, isPro }: { sprint: ExamSprint | null; isPro: boolean }) {
  const { dict, t, locale } = useI18n();
  const s = dict.sprint;
  const tagLabel = useTagLabel();
  const [sheet, setSheet] = useState<SavedSheet | null>(sprint?.sheet ?? null);
  const [topic, setTopic] = useState(sprint?.topic ?? "");
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!sprint) {
    return (
      <div className="flex-1 bg-paper">
        <NotebookPage className="pb-16">
          <NotebookHeader title={<>{s.title} <span className="marker-underline italic">{s.titleAccent}</span></>} />
          <div className="max-w-2xl space-y-3">
            <p className="font-display text-xl font-semibold text-ink">{s.noGoalTitle}</p>
            <p className="text-[15px] leading-relaxed text-ink-soft">{s.noGoalBody}</p>
            <Button asChild>
              <Link href="/dashboard">{s.noGoalCta}</Link>
            </Button>
          </div>
        </NotebookPage>
      </div>
    );
  }

  const prepare = async () => {
    if (writing) return;
    setWriting(true);
    setError(null);
    try {
      const res = await fetch("/api/exam-plan/sheet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, topic }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.sheet) throw new Error(s.errors[data.code as keyof typeof s.errors] ?? s.errors.generate);
      setSheet({ content: data.sheet, createdAt: data.createdAt, locale: data.locale, topic: data.topic });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : s.errors.generate);
    } finally {
      setWriting(false);
    }
  };

  const { stage, daysLeft, items, mistakes, level } = sprint;
  const examDay = new Date(`${sprint.examDate}T00:00:00`);
  const fmt = (d: Date, withWeekday = true) =>
    d.toLocaleDateString(locale, withWeekday ? { weekday: "long", day: "numeric", month: "long" } : { day: "numeric", month: "long" });
  const done = items.filter((i) => i.done).length;
  const content: ExamSheet | null = sheet?.content ?? null;
  const liveHref = `/exam/oral/setup?mode=live&level=${level}`;

  return (
    <div className="flex-1 bg-paper">
      <NotebookPage className="pb-16">
        <NotebookHeader
          eyebrow={`${sprint.levelLabel} · ${fmt(examDay)}`}
          title={<>{s.title} <span className="marker-underline italic">{s.titleAccent}</span></>}
          subtitle={t(`sprint.subtitle.${stage}`, { n: daysLeft })}
          aside={stage !== "past" && (
            <p className="text-left font-display text-ink sm:text-right">
              {daysLeft === 0 ? (
                <span className="marker-underline text-5xl font-semibold">{s.todayUnit}</span>
              ) : (
                <>
                  <span className="marker-underline text-6xl font-semibold tabular-nums leading-none">{daysLeft}</span>
                  <span className="ml-2 text-lg text-ink-soft">{daysLeft === 1 ? s.dayUnit : s.daysUnit}</span>
                </>
              )}
            </p>
          )}
        />

        {stage === "past" && (
          <div className="mb-8">
            <Button asChild variant="outline">
              <Link href="/dashboard">{s.noGoalCta}</Link>
            </Button>
          </div>
        )}
            <Section n={1} title={s.planTitle} eyebrow={t("sprint.progress", { done, total: items.length })}>
              <div className="grid gap-10 lg:grid-cols-3">
                <SprintChecklist items={items} examDate={sprint.examDate} className="md:grid-cols-2 lg:col-span-2" />
                <SprintBlock title={s.blockExamDay} when={fmt(examDay)}>
                  <ol className="list-decimal space-y-2 pl-5 text-sm leading-snug text-ink marker:text-ink-soft">
                    {[s.examDayStep1, s.examDayStep2, s.examDayStep3, s.examDayStep4].map((step) => <li key={step}>{step}</li>)}
                  </ol>
                  <InkLink href={liveHref} className="pt-1">{s.warmUp}</InkLink>
                </SprintBlock>
              </div>
            </Section>

            <Section n={2} title={s.sheetTitle} eyebrow={s.sheetEyebrow} action={<CheatSheetPdfButton sprint={sprint} sheet={content} />}>
              <div className="space-y-10">
                {content?.message && (
                  <div className="flex max-w-3xl gap-3 border-l-2 border-marker pl-4">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden />
                    <div>
                      <p className={eyebrow}>{s.messageTitle}</p>
                      <p className="mt-1 font-hand text-xl leading-snug text-pen">{content.message}</p>
                    </div>
                  </div>
                )}

                <div className="grid gap-10 lg:grid-cols-2">
                  <div>
                    <p className={cn(eyebrow, "mb-2")}>{s.mistakesTitle}</p>
                    {mistakes.length === 0 ? (
                      <p className="text-sm text-ink-soft">{s.mistakesEmpty}</p>
                    ) : (
                      <ul className="divide-y divide-rule border-y border-rule">
                        {mistakes.map((m) => (
                          <li key={m.tag} className="space-y-1 py-3">
                            <div className="flex items-baseline justify-between gap-3">
                              <span className="font-semibold text-ink">{tagLabel(m.tag)}</span>
                              <span className="text-xs font-semibold tabular-nums text-pen">{t("sprint.mistakeCount", { n: m.count })}</span>
                            </div>
                            {m.quote && (
                              <p className="text-sm">
                                <span className="text-pen line-through decoration-pen/70">{m.quote}</span>
                                <span className="text-ink-soft"> → </span>
                                <span className="font-medium text-ink">{m.correction}</span>
                              </p>
                            )}
                            <p className="text-xs leading-relaxed text-ink-soft">{content?.rules.find((r) => r.tag === m.tag)?.rule ?? m.explanation}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-3">
                    <p className={eyebrow}>{s.topicTitle}</p>
                    <p className="text-sm text-ink-soft">{s.topicHint}</p>
                    <textarea
                      value={topic}
                      onChange={(e) => setTopic(e.target.value.slice(0, MAX_TOPIC_CHARS))}
                      placeholder={s.topicPlaceholder}
                      rows={6}
                      className="w-full rounded-md border border-rule bg-transparent px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-marker"
                    />
                    {!isPro ? (
                      <p className="flex items-start gap-2 text-sm text-ink-soft">
                        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                        <span>
                          {s.aiLocked}{" "}
                          <Link href="/pricing" className="font-medium text-ink underline decoration-marker decoration-4 underline-offset-2">{dict.readiness.upgrade}</Link>
                        </span>
                      </p>
                    ) : writing ? (
                      <div role="status" aria-live="polite" className="flex items-start gap-3 border-l-2 border-marker py-1 pl-3">
                        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-ink-soft" aria-hidden />
                        <div>
                          <p className="text-sm font-semibold text-ink">{s.generating}</p>
                          <p className="text-xs text-ink-soft">{s.generatingHint}</p>
                        </div>
                      </div>
                    ) : (
                      <Button onClick={prepare} variant={content ? "outline" : "default"} className="gap-1.5">
                        <Sparkles className="h-4 w-4" aria-hidden /> {content ? s.regenerate : s.generate}
                      </Button>
                    )}
                    {error && (
                      <p role="alert" className="flex items-center gap-1.5 text-sm text-pen">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden /> {error}
                      </p>
                    )}
                  </div>
                </div>

                {content && content.topicQuestions.length > 0 && (
                  <div className="grid gap-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                    <div>
                      <p className={cn(eyebrow, "mb-2")}>{s.topicQuestionsTitle}</p>
                      <ol className="divide-y divide-rule border-y border-rule">
                        {content.topicQuestions.map((q, i) => (
                          <li key={i} className="flex gap-4 py-3">
                            <span className="font-display text-xl font-semibold leading-none text-ink-soft/70 tabular-nums">{i + 1}</span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="text-[15px] font-medium text-ink">{q.question}</p>
                              {q.opener && <p className="text-sm text-ink"><span className="text-ink-soft">{s.opener} </span><em>{q.opener}</em></p>}
                              {q.tip && <p className="text-xs leading-relaxed text-ink-soft">{q.tip}</p>}
                            </div>
                          </li>
                        ))}
                      </ol>
                    </div>
                    {content.topicRisks.length > 0 && (
                      <div>
                        <p className={cn(eyebrow, "mb-2")}>{s.topicRisksTitle}</p>
                        <ul className="space-y-2 text-sm leading-snug text-ink">
                          {content.topicRisks.map((r) => (
                            <li key={r} className="border-l-2 border-pen pl-3">{r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {content && content.phrases.length > 0 && (
                  <div>
                    <p className={cn(eyebrow, "mb-2")}>{s.phrasesTitle}</p>
                    <ul className="grid gap-x-10 gap-y-2 sm:grid-cols-2">
                      {content.phrases.map((p) => (
                        <li key={p.phrase} className="border-b border-rule py-2">
                          <p className="text-[15px] font-medium text-ink">{p.phrase}</p>
                          {p.use && <p className="text-xs text-ink-soft">{p.use}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* The format and how to build each writing live in the exam guide (one place for "what the exam is like"). */}
                <p className="text-sm text-ink-soft">
                  {s.formatInGuide}{" "}
                  <InkLink href="/tips#genres" className="ml-1">{s.formatInGuideLink}</InkLink>
                </p>
              </div>
            </Section>
      </NotebookPage>
    </div>
  );
}
