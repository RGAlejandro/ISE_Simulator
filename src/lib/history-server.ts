import { prisma } from "@/lib/prisma";
import {
  ACTIVITY_DAYS,
  STREAK_DAYS,
  activityBuckets,
  mergeExams,
  onePerDay,
  pageOf,
  scoreStats,
  streakOf,
  type ActivityBucket,
  type ExamRow,
  type HistoryFilters,
  type Paged,
} from "@/lib/history";
import type { ExamLevel, ExamStatus, WrittenExamMode } from "@prisma/client";

const DAY_MS = 86_400_000;

export interface ActivityStats {
  avgScore: number | null;
  bestScore: number | null;
  /** Days in a row with any practice (see streakOf). */
  streak: number;
  /** Practice sessions per day, last 14 days. */
  activity14: ActivityBucket[];
  last7Count: number;
  evaluatedCount: number;
  totalExams: number;
}

/**
 * The learner's activity: every kind of practice counts as a session (exams,
 * writings, listenings, readings, translations, quizzes and lessons), and a
 * day of flashcard reviews counts as one. Scores are the exams' (written and oral).
 */
export async function loadActivityStats(userId: string, now = new Date()): Promise<ActivityStats> {
  const since = new Date(now.getTime() - STREAK_DAYS * DAY_MS);
  const recent = { userId, createdAt: { gte: since } };
  const at = { select: { createdAt: true } } as const;
  const visible = { userId, hiddenAt: null };

  const [sessions, reviews, totals, scores] = await Promise.all([
    Promise.all([
      prisma.writtenExam.findMany({ where: { ...recent, hiddenAt: null }, ...at }),
      prisma.oralExam.findMany({ where: { ...recent, hiddenAt: null }, ...at }),
      prisma.writingDraft.findMany({ where: { createdAt: { gte: since }, practice: { userId } }, ...at }),
      prisma.listeningSession.findMany({ where: recent, ...at }),
      prisma.readingSession.findMany({ where: recent, ...at }),
      prisma.translationSession.findMany({ where: recent, ...at }),
      prisma.grammarSession.findMany({ where: recent, ...at }),
    ]),
    prisma.reviewLog.findMany({ where: recent, ...at }),
    Promise.all([prisma.writtenExam.count({ where: visible }), prisma.oralExam.count({ where: visible })]),
    Promise.all([
      prisma.writtenExam.findMany({ where: { ...visible, score: { not: null } }, select: { score: true } }),
      prisma.oralExam.findMany({ where: { ...visible, overallScore: { not: null } }, select: { overallScore: true } }),
    ]),
  ]);

  const events = [...sessions.flat().map((s) => s.createdAt), ...onePerDay(reviews.map((r) => r.createdAt))];
  const buckets = activityBuckets(events, now, STREAK_DAYS);
  const activity14 = buckets.slice(-ACTIVITY_DAYS);
  const all = [...scores[0].map((w) => w.score!), ...scores[1].map((o) => o.overallScore!)];
  const { avg, best } = scoreStats(all);

  return {
    avgScore: avg,
    bestScore: best,
    streak: streakOf(buckets),
    activity14,
    last7Count: activity14.slice(-7).reduce((a, b) => a + b.count, 0),
    evaluatedCount: all.length,
    totalExams: totals[0] + totals[1],
  };
}

const writtenSelect = { id: true, level: true, mode: true, status: true, score: true, createdAt: true } as const;
const oralSelect = { id: true, level: true, mode: true, status: true, overallScore: true, createdAt: true } as const;

/** The learner's newest exams, written and oral together. */
export async function loadRecentExams(userId: string, take = 5): Promise<ExamRow[]> {
  const where = { userId, hiddenAt: null };
  const order = { createdAt: "desc" } as const;
  const [written, oral] = await Promise.all([
    prisma.writtenExam.findMany({ where, orderBy: order, take, select: writtenSelect }),
    prisma.oralExam.findMany({ where, orderBy: order, take, select: oralSelect }),
  ]);
  return mergeExams(written, oral).slice(0, take);
}

export interface ExamHistory extends Paged<ExamRow> {
  /** All the learner's exams, whatever the filters. */
  all: number;
}

/** One page of the learner's exams, filtered. Hidden (removed) exams are left out. */
export async function loadExamHistory(userId: string, f: HistoryFilters): Promise<ExamHistory> {
  const visible = { userId, hiddenAt: null };
  const level = f.level === "all" ? {} : { level: f.level as ExamLevel };
  const status = f.status === "all" ? {} : { status: f.status as ExamStatus };
  const mode: { mode?: WrittenExamMode } = f.type === "written" ? { mode: "FULL" } : f.type === "reading" ? { mode: "READING" } : {};
  const order = { createdAt: "desc" } as const;

  // Merged and sorted across both tables, then paged.
  const [written, oral, totals] = await Promise.all([
    f.type === "oral" ? [] : prisma.writtenExam.findMany({ where: { ...visible, ...level, ...status, ...mode }, orderBy: order, select: writtenSelect }),
    f.type === "written" || f.type === "reading" ? [] : prisma.oralExam.findMany({ where: { ...visible, ...level, ...status }, orderBy: order, select: oralSelect }),
    Promise.all([prisma.writtenExam.count({ where: visible }), prisma.oralExam.count({ where: visible })]),
  ]);
  return { ...pageOf(mergeExams(written, oral), f.page), all: totals[0] + totals[1] };
}
