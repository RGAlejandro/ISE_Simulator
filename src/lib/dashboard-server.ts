import { EXAM_LEVELS } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { getLevelSpec } from "@/lib/prompts/written-exam";
import { getReviewQueue } from "@/lib/srs-server";
import { daysUntil, leastPractisedGenre, phaseFor, startOfWeek, weeklyTargets } from "@/lib/study-plan";
import { isProUser } from "@/lib/user";
import { getReadiness } from "@/lib/readiness-server";
import { getStudentAssignments } from "@/lib/teams-server";
import { sprintOnDashboard, sprintPlan, sprintStage, weakestFirst } from "@/lib/exam-sprint";
import { getSprintActivity } from "@/lib/exam-sprint-server";
import { loadActivityStats, loadRecentExams } from "@/lib/history-server";
import { unfinishedExams } from "@/lib/history";
import type { ReadinessReport } from "@/lib/readiness";
import { firstStep, parseSelfAssessment } from "@/lib/welcome";
import { canonicalGenre } from "@/lib/writing";
import type { ExamPlanData } from "@/components/dashboard/exam-plan-card";
import type { ExamLevel, WritingTaskType } from "@/types";
import type { ExamModules, Plan, SubscriptionStatus, TargetBand } from "@prisma/client";

/**
 * Countdown + weekly plan data; only queried once the learner has set an exam
 * date. In the last week the exam plan's checklist replaces the weekly targets.
 */
async function getExamPlan(user: {
  id: string; examDate: Date | null; examLevel: ExamLevel | null; examModules: ExamModules; targetBand: TargetBand;
}, readiness: Promise<{ report: ReadinessReport | null }>): Promise<ExamPlanData> {
  const levels = EXAM_LEVELS.map((l) => ({ value: l.value as ExamLevel, label: `${l.label} (${l.cefr})` }));
  const focus = { examModules: user.examModules, targetBand: user.targetBand, examLevel: user.examLevel };
  if (!user.examDate || !user.examLevel) return { goal: null, focus, levels, plan: null };

  const now = new Date();
  const weekStart = startOfWeek(now);
  const level = user.examLevel;
  const spec = getLevelSpec(level);

  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);

  const [writingWeek, reviewLogs, readingWeek, oralWeek, mockWeek, queue, wroteToday, firstDrafts, practised] = await Promise.all([
    prisma.writingDraft.count({ where: { version: 1, createdAt: { gte: weekStart }, practice: { userId: user.id } } }),
    prisma.reviewLog.findMany({ where: { userId: user.id, createdAt: { gte: weekStart } }, select: { createdAt: true } }),
    // Reading = Trinity Reading practice (Tasks 1 and 2) plus vocabulary readings.
    Promise.all([
      prisma.readingSession.count({ where: { userId: user.id, createdAt: { gte: weekStart } } }),
      prisma.writtenExam.count({ where: { userId: user.id, mode: "READING", createdAt: { gte: weekStart } } }),
    ]).then(([a, b]) => a + b),
    prisma.oralExam.count({ where: { userId: user.id, createdAt: { gte: weekStart } } }),
    prisma.writtenExam.count({ where: { userId: user.id, mode: "FULL", createdAt: { gte: weekStart } } }),
    getReviewQueue(user.id, now),
    // A first draft submitted today ticks off today's writing.
    prisma.writingDraft.findFirst({
      where: { version: 1, createdAt: { gte: startOfDay }, practice: { userId: user.id } },
      orderBy: { createdAt: "desc" },
      select: { practice: { select: { id: true, genre: true } } },
    }),
    prisma.writingDraft.findMany({
      where: { version: 1, practice: { userId: user.id, level } },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { score: true },
    }),
    prisma.writingPractice.findMany({
      where: { userId: user.id, level, hiddenAt: null, drafts: { some: {} } },
      select: { genre: true, taskType: true, task: true },
    }),
  ]);

  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const reviewDays = new Set(reviewLogs.map((l) => dayKey(l.createdAt)));

  // Older practices use the previous labels ("discursive essay", "formal email or letter").
  const offered = [...new Set([...spec.writingTypes.riw, ...spec.writingTypes.ew])];
  const genreCounts: Record<string, number> = {};
  for (const p of practised) {
    const g = canonicalGenre(p.genre, offered, (p.task as { prompt?: string } | null)?.prompt ?? "");
    genreCounts[g] = (genreCounts[g] ?? 0) + 1;
  }
  const task3Count = practised.filter((p) => p.taskType === "READING_INTO_WRITING").length;
  // Alternate task types: whichever has been practised less comes next.
  const suggestedType: WritingTaskType = task3Count < practised.length - task3Count ? "READING_INTO_WRITING" : "EXTENDED_WRITING";
  const genres = suggestedType === "READING_INTO_WRITING" ? spec.writingTypes.riw : spec.writingTypes.ew;
  const allGenres = new Set([...spec.writingTypes.riw, ...spec.writingTypes.ew]);

  const daysLeft = daysUntil(user.examDate, now);
  const phase = phaseFor(daysLeft);
  const stage = sprintStage(daysLeft);
  const examDate = user.examDate;
  const sprint = sprintOnDashboard(stage)
    ? await Promise.all([getSprintActivity(user.id, examDate), readiness]).then(([activity, r]) => ({
        stage,
        items: sprintPlan({ modules: user.examModules, level, weakestFirst: weakestFirst(r.report), activity }),
      }))
    : null;

  return {
    goal: { examDate: user.examDate.toISOString().slice(0, 10), examLevel: level },
    focus,
    levels,
    plan: {
      daysLeft,
      phase,
      // Only the module(s) still to pass: R&W drops oral practice, S&L drops writing and the written mock.
      targets: weeklyTargets(phase, {
        writing: writingWeek,
        reviewDays: reviewDays.size,
        reading: readingWeek,
        oral: oralWeek,
        mock: mockWeek,
      }).filter((tg) =>
        user.examModules === "READING_WRITING" ? tg.key !== "oral"
          : user.examModules === "SPEAKING_LISTENING" ? tg.key !== "writing" && tg.key !== "mock"
          : true),
      dueToday: queue.total,
      reviewedToday: queue.reviewedToday,
      wroteToday: wroteToday ? { practiceId: wroteToday.practice.id, genre: wroteToday.practice.genre } : null,
      suggestion: { taskType: suggestedType, genre: leastPractisedGenre(genres, genreCounts) },
      writingScores: firstDrafts.map((d) => d.score).reverse(),
      genresCovered: [...allGenres].filter((g) => genreCounts[g]).length,
      genresTotal: allGenres.size,
      sprint,
    },
  };
}

type DashboardUser = {
  id: string;
  name: string | null;
  email: string;
  plan: Plan;
  examDate: Date | null;
  examLevel: ExamLevel | null;
  examModules: ExamModules;
  targetBand: TargetBand;
  selfAssessment?: unknown;
  subscription?: { status: SubscriptionStatus; currentPeriodEnd: Date | null } | null;
};

/**
 * Everything the learner dashboard shows, for one user. Shared by /dashboard
 * (the learner's own) and the admin's read-only learner profile.
 */
export async function loadDashboardData(user: DashboardUser, now = new Date()) {
  const readinessP = getReadiness(user.id);
  const [examPlan, readiness, assignments, stats, recentExams] = await Promise.all([
    getExamPlan(user, readinessP),
    readinessP,
    getStudentAssignments(user.id),
    loadActivityStats(user.id, now),
    loadRecentExams(user.id),
  ]);
  const readinessLevel = EXAM_LEVELS.find((l) => l.value === readiness.level);
  const { totalExams, ...rest } = stats;

  return {
    user: { name: user.name, email: user.email, plan: user.plan },
    /** Shown on the admin's learner profile; the learner finds them in My progress › History. */
    recentExams,
    /** Exams left halfway in the last days: offered in "Today". */
    unfinished: unfinishedExams(recentExams, now),
    totalExams,
    levels: EXAM_LEVELS as unknown as Array<{ value: string; label: string; cefr: string; color: string }>,
    isPro: isProUser(user),
    examPlan,
    firstStep: firstStep(user.examModules, user.examLevel, parseSelfAssessment(user.selfAssessment)),
    assignments,
    readiness: readiness.report && readinessLevel ? { report: readiness.report, levelLabel: `${readinessLevel.label} (${readinessLevel.cefr})` } : null,
    stats: rest,
  };
}

export type DashboardData = Awaited<ReturnType<typeof loadDashboardData>>;
