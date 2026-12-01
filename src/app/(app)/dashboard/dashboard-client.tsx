"use client";

import { useState } from "react";
import Link from "next/link";
import { useI18n } from "@/components/i18n/language-provider";
import { ArrowRight, ChevronRight } from "lucide-react";
import { ExamCountdown, ExamGoalForm, GoalSummary, ReadOnlyContext, TodayItems, TodayRow, WeekPlan, type ExamPlanData } from "@/components/dashboard/exam-plan-card";
import { ReadinessCard, ReadinessLine } from "@/components/dashboard/readiness-card";
import { AssignmentRows } from "@/components/dashboard/assignments-card";
import { SprintChecklist } from "@/components/exam-plan/sprint-checklist";
import { ActivitySummary } from "@/components/progress/activity-summary";
import { BAND_KEY, ExamListRow, LEVEL_SHORT } from "@/components/progress/exam-list-row";
import { InkLink, Ledger, LedgerRow, NotebookHeader, NotebookPage, Section, Stamp } from "@/components/notebook/notebook";
import type { StudentAssignment } from "@/lib/teams-server";
import type { ReadinessReport } from "@/lib/readiness";
import type { ActivityStats } from "@/lib/history-server";
import { HISTORY_PATH, type ExamRow } from "@/lib/history";
import { cn } from "@/lib/utils";
import { bandFromScore } from "@/lib/writing";
import { SPRINT_BANNER_DAYS } from "@/lib/exam-sprint";
import type { FirstStep } from "@/lib/welcome";

interface DashboardClientProps {
  user: { name: string | null; email: string; plan: string };
  isPro: boolean;
  /** Shown on the admin's learner profile only (the learner has My progress › History). */
  recentExams: ExamRow[];
  /** Exams left halfway in the last days, offered in "Today". */
  unfinished: ExamRow[];
  totalExams: number;
  levels: Array<{ value: string; label: string; cefr: string; color: string }>;
  stats: Omit<ActivityStats, "totalExams">;
  examPlan: ExamPlanData;
  /** The recommended first marked exercise (from the welcome's self-assessment). */
  firstStep: FirstStep;
  readiness: { report: ReadinessReport; levelLabel: string } | null;
  assignments: StudentAssignment[];
  /** Admin viewing a learner: no editing, no action links, and the full picture (readiness, activity, exams, texts, lists). */
  profile?: {
    userId: string;
    meta: string;
    writings: { id: string; title: string; genre: string; taskType: string; versions: number; score: number | null; updatedAt: string }[];
    lists: { id: string; name: string; emoji: string; words: number }[];
  };
}

function greetingKey() {
  const h = new Date().getHours();
  if (h < 5)  return "dashboard.greeting.late";
  if (h < 12) return "dashboard.greeting.morning";
  if (h < 18) return "dashboard.greeting.afternoon";
  return "dashboard.greeting.evening";
}

export function DashboardClient({ user, isPro, recentExams, unfinished, totalExams, stats, examPlan, firstStep, readiness, assignments, profile }: DashboardClientProps) {
  const { t, dict, locale } = useI18n();
  const nb = dict.dashboard.nb;
  const [editingGoal, setEditingGoal] = useState(false);

  const plan = examPlan.plan;
  const readOnly = !!profile;
  const continueRows = readOnly ? [] : unfinished;
  const hasToday = assignments.length > 0 || continueRows.length > 0 || (!!plan && plan.phase !== "examDay" && plan.phase !== "past");
  const todayLabel = new Date().toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  const sessions14 = stats.activity14.reduce((a, b) => a + b.count, 0);

  // In the last week the exam plan's checklist is the plan; before that, the weekly targets.
  const sprint = plan?.sprint ?? null;
  const showWeek = !!plan && plan.phase !== "examDay" && plan.phase !== "past";
  // A brand-new learner gets a guided start instead of empty sections.
  const hasEvidence = (readiness?.report.overall.observations ?? 0) > 0;
  const hasLevel = !!examPlan.focus.examLevel;
  const onboarding = !readOnly && (!hasLevel || !hasEvidence);
  const showToday = hasToday || !onboarding;
  // The learner's dashboard answers "what do I do today?": the chance is one line, the detail lives in My progress.
  const showReadinessLine = !readOnly && !!readiness && hasEvidence;
  // The banner points to the plan while it isn't on this page: the week before it starts, and on the day.
  const showBanner = !readOnly && !!plan && plan.daysLeft >= 0 && plan.daysLeft <= SPRINT_BANNER_DAYS && !sprint;
  // Section numbers in the margin follow the sections actually shown.
  const order = [
    onboarding ? "start" : null, showToday ? "today" : null, readOnly && readiness ? "readiness" : null, showWeek ? "week" : null,
    readOnly ? "activity" : null, readOnly && recentExams.length > 0 ? "recent" : null,
    profile ? "writings" : null, profile ? "lists" : null,
  ].filter(Boolean);
  const num = (key: string) => order.indexOf(key) + 1;

  return (
    <ReadOnlyContext.Provider value={readOnly}>
    <div className="flex-1 bg-paper">
      <NotebookPage>
        {profile && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-6">
            <p className="font-hand text-xl leading-none text-pen">{t("adminProfile.banner", { name: user.name ?? user.email })}</p>
            <InkLink href="/admin/users">{dict.adminProfile.back}</InkLink>
          </div>
        )}
        <NotebookHeader
          eyebrow={profile ? profile.meta : <>{t(greetingKey())} · <span className="first-letter:uppercase">{todayLabel}</span></>}
          title={user.name || user.email.split("@")[0]}
          subtitle={profile ? <>{user.email}<GoalSummary data={examPlan} /></> : (
            <>
              {stats.streak > 0 ? t("dashboard.streakLine", { n: stats.streak }) : t("dashboard.welcomeLine")}
              {!isPro && (
                <Link href="/pricing" className="ml-2 font-medium text-ink underline decoration-marker decoration-4 underline-offset-2">
                  {t("common.upgrade")}
                </Link>
              )}
              <GoalSummary data={examPlan} />
            </>
          )}
          aside={<ExamCountdown data={examPlan} onEdit={readOnly ? undefined : () => setEditingGoal(true)} />}
        />

        {showReadinessLine && readiness && <ReadinessLine report={readiness.report} />}

        {showBanner && plan && (
          <Link
            href="/exam-plan"
            className="group mb-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-y-2 border-ink bg-marker/25 px-4 py-4"
          >
            <span className="min-w-0">
              <span className="block font-display text-xl font-semibold text-ink">
                {plan.daysLeft === 0 ? dict.sprint.banner.today : plan.daysLeft === 1 ? dict.sprint.banner.tomorrow : t("sprint.banner.days", { n: plan.daysLeft })}
              </span>
              <span className="block text-sm text-ink-soft">{dict.sprint.banner.body}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              {dict.sprint.banner.cta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>
        )}

        {!readOnly && editingGoal && (
          <Section title={dict.goal.change}>
            <ExamGoalForm data={examPlan} onCancel={() => setEditingGoal(false)} />
          </Section>
        )}

        {onboarding && (
          <Section n={num("start")} title={nb.start.title}>
            <p className="-mt-2 mb-4 max-w-2xl text-sm leading-relaxed text-ink-soft">{nb.start.intro}</p>
            <ol className="divide-y divide-rule border-y border-rule">
              <StartStep n={1} done={hasLevel} title={nb.start.step1} meta={nb.start.step1Meta}>
                {!hasLevel && <div className="pb-5 pl-12"><ExamGoalForm data={examPlan} /></div>}
              </StartStep>
              <StartStep
                n={2}
                done={hasEvidence || totalExams > 0}
                title={t("dashboard.nb.start.step2", { skill: dict.readiness.skill[firstStep.skill] })}
                meta={firstStep.selfRated ? dict.welcome.start.reasonSelf : dict.welcome.start.reasonDefault}
                href={firstStep.href}
              />
              <StartStep n={3} done={hasEvidence} title={nb.start.step3} meta={nb.start.step3Meta} href="/readiness" />
            </ol>
          </Section>
        )}

        {showToday && <Section n={num("today")} title={nb.today} action={readOnly ? undefined : <InkLink href="/practice">{nb.toPractice}</InkLink>}>
          {hasToday ? (
            <ul className="divide-y divide-rule border-y border-rule">
              <AssignmentRows items={assignments} />
              {continueRows.map((e) => (
                <TodayRow
                  key={e.id}
                  href={e.type === "written" ? `/exam/written/${e.id}` : `/exam/oral/${e.id}`}
                  label={e.reading ? nb.continueReading : e.type === "written" ? nb.continueWritten : nb.continueOral}
                  meta={`${LEVEL_SHORT[e.level] ?? e.level} · ${dict.dashboard.exam.inProgress}`}
                />
              ))}
              <TodayItems data={examPlan} />
            </ul>
          ) : (
            <p className="text-sm text-ink-soft">{nb.nothingToday}</p>
          )}
        </Section>}

        {readOnly && readiness && (
          <Section n={num("readiness")} eyebrow={readiness.levelLabel} title={nb.readiness}>
            <ReadinessCard report={readiness.report} />
          </Section>
        )}

        {plan && showWeek && (sprint ? (
          <Section
            n={num("week")}
            eyebrow={t("sprint.progress", { done: sprint.items.filter((i) => i.done).length, total: sprint.items.length })}
            title={dict.sprint.navLabel}
            action={readOnly ? undefined : <InkLink href="/exam-plan">{nb.sprintLink}</InkLink>}
          >
            <p className="-mt-2 mb-5 max-w-2xl text-sm text-ink-soft">{t(`sprint.subtitle.${sprint.stage}`, { n: plan.daysLeft })}</p>
            <SprintChecklist items={sprint.items} examDate={examPlan.goal!.examDate} />
          </Section>
        ) : (
          <Section
            n={num("week")}
            eyebrow={t("dashboard.nb.phase", { phase: dict.dashboard.plan.phase[plan.phase as keyof typeof dict.dashboard.plan.phase] })}
            title={nb.week}
          >
            <p className="-mt-2 mb-4 max-w-2xl text-sm text-ink-soft">{dict.dashboard.plan.phaseHint[plan.phase as keyof typeof dict.dashboard.plan.phaseHint]}</p>
            <WeekPlan data={examPlan} />
          </Section>
        ))}

        {!readOnly && (totalExams > 0 || sessions14 > 0) && (
          <p className="pb-4 pt-2 text-sm text-ink-soft">
            <Link href={HISTORY_PATH} className="font-medium text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-marker">
              {nb.historyLink}
            </Link>
            <span className="ml-2">{t("dashboard.nb.historyMeta", { exams: totalExams })}</span>
          </p>
        )}

        {readOnly && (
          <Section n={num("activity")} title={nb.activity}>
            <ActivitySummary stats={{ ...stats, totalExams }} />
          </Section>
        )}

        {readOnly && recentExams.length > 0 && (
          <Section n={num("recent")} title={t("dashboard.recent.title")}>
            <div className="divide-y divide-rule border-y border-rule">
              {recentExams.map((exam) => (
                <ExamListRow key={`${exam.type}-${exam.id}`} exam={exam} isPro />
              ))}
            </div>
          </Section>
        )}

        {profile && (
          <Section n={num("writings")} title={dict.adminProfile.writingsTitle}>
            {profile.writings.length === 0 ? (
              <p className="text-sm text-ink-soft">{dict.adminProfile.writingsEmpty}</p>
            ) : (
              <ul className="divide-y divide-rule border-y border-rule">
                {profile.writings.map((w) => {
                  const band = w.score !== null ? bandFromScore(w.score) : null;
                  return (
                    <li key={w.id}>
                      <Link href={`/writing/${w.id}`} className="group flex items-center gap-4 py-3">
                        <span className="w-10 shrink-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-soft">{w.taskType === "READING_INTO_WRITING" ? "T3" : "T4"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium text-ink group-hover:underline decoration-marker decoration-4 underline-offset-2">{w.title}</span>
                          <span className="block text-xs text-ink-soft first-letter:uppercase">
                            {w.genre} · {w.versions === 1 ? dict.adminProfile.versionOne : t("adminProfile.versions", { n: w.versions })} · {new Date(w.updatedAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}
                          </span>
                        </span>
                        {w.score !== null && <span className="font-display text-xl tabular-nums text-ink">{w.score.toFixed(1)}</span>}
                        <span className="hidden w-28 justify-end sm:flex">{band && <Stamp band={band}>{t(BAND_KEY[band])}</Stamp>}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
        )}

        {profile && (
          <Section n={num("lists")} title={dict.adminProfile.listsTitle}>
            {profile.lists.length === 0 ? (
              <p className="text-sm text-ink-soft">{dict.adminProfile.listsEmpty}</p>
            ) : (
              <Ledger className="max-w-xl">
                {profile.lists.map((l) => (
                  <LedgerRow key={l.id} label={`${l.emoji} ${l.name}`} value={t("adminProfile.words", { n: l.words })} />
                ))}
              </Ledger>
            )}
          </Section>
        )}
      </NotebookPage>
    </div>
    </ReadOnlyContext.Provider>
  );
}

/** One step of the first-run guide: a checkbox, a title and, when pending, a link. */
function StartStep({ n, done, title, meta, href, children }: {
  n: number; done: boolean; title: string; meta: string; href?: string; children?: React.ReactNode;
}) {
  const head = (
    <span className="flex items-center gap-4 py-3.5">
      <span
        aria-hidden
        className={cn(
          "grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 font-display text-sm font-semibold",
          done ? "border-ink bg-ink text-paper" : "border-ink-soft/50 text-ink-soft",
        )}
      >
        {done ? "✓" : n}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[15px] font-medium", done ? "text-ink-soft line-through decoration-ink-soft/50" : "text-ink group-hover:underline decoration-marker decoration-4 underline-offset-2")}>{title}</span>
        <span className="block text-xs text-ink-soft">{meta}</span>
      </span>
      {href && !done && <ChevronRight className="h-4 w-4 shrink-0 text-ink-soft group-hover:text-ink" />}
    </span>
  );
  return (
    <li>
      {href && !done ? <Link href={href} className="group block">{head}</Link> : head}
      {children}
    </li>
  );
}
