import { prisma } from "@/lib/prisma";
import { EXAM_LEVELS, ORAL_TASKS_BY_LEVEL, ORAL_TASK_MINUTES } from "@/lib/constants";
import { getLevelSpec } from "@/lib/prompts/written-exam";
import { conversationSubjectAreas } from "@/lib/prompts/oral-exam";
import { daysUntil } from "@/lib/study-plan";
import { QUIZ_TYPE } from "@/lib/quiz";
import { LESSON_TYPE } from "@/lib/teacher";
import { type ExamModulesValue, type TargetBandValue } from "@/lib/readiness";
import { loadLearnerProfile } from "@/lib/learner-profile-server";
import {
  sanitizeSheet,
  sheetMistakes,
  sprintPlan,
  sprintStage,
  sprintWindows,
  weakestFirst,
  type ExamSheet,
  type SheetMistake,
  type SprintActivity,
  type SprintItem,
  type SprintStage,
} from "@/lib/exam-sprint";
import type { ExamLevel } from "@/types";

export interface ExamFormat {
  rwMinutes: number;
  task3Words: { min: number; max: number };
  task4Words: { min: number; max: number };
  genres: string[];
  oral: { task: string; minutes: number }[];
  subjectAreas: string[];
}

export interface SavedSheet {
  content: ExamSheet;
  createdAt: string;
  locale: string;
  topic: string;
}

export interface ExamSprint {
  level: ExamLevel;
  levelLabel: string;
  examDate: string;
  daysLeft: number;
  stage: SprintStage;
  items: SprintItem[];
  format: ExamFormat;
  mistakes: SheetMistake[];
  /** The Topic notes to start from: the last sheet's, else the last oral exam's. */
  topic: string;
  sheet: SavedSheet | null;
}

export function examFormat(level: ExamLevel): ExamFormat {
  const spec = getLevelSpec(level);
  return {
    rwMinutes: spec.examDuration,
    task3Words: spec.writingWordLimit.riw,
    task4Words: spec.writingWordLimit.ew,
    genres: [...new Set([...spec.writingTypes.riw, ...spec.writingTypes.ew])],
    oral: ORAL_TASKS_BY_LEVEL[level].map((task) => ({ task, minutes: ORAL_TASK_MINUTES[level]?.[task] ?? 0 })),
    subjectAreas: [...conversationSubjectAreas(level)],
  };
}

/** What the learner has done in each block's window (the rehearsal week, the eve). */
export async function getSprintActivity(userId: string, examDate: Date): Promise<SprintActivity> {
  const { rehearsalSince, eveSince } = sprintWindows(examDate);
  const [mock, topic, writing, listening, mistakes, vocabulary] = await Promise.all([
    prisma.writtenExam.count({ where: { userId, mode: "FULL", status: "EVALUATED", createdAt: { gte: rehearsalSince } } }),
    prisma.oralExam.count({ where: { userId, status: "EVALUATED", selectedTasks: { has: "TOPIC" }, createdAt: { gte: rehearsalSince } } }),
    prisma.writingDraft.count({ where: { version: 1, createdAt: { gte: rehearsalSince }, practice: { userId } } }),
    prisma.listeningSession.count({ where: { userId, status: "COMPLETED", createdAt: { gte: rehearsalSince } } }),
    prisma.grammarSession.count({ where: { userId, exerciseType: { in: [QUIZ_TYPE, LESSON_TYPE] }, completedAt: { gte: eveSince } } }),
    prisma.reviewLog.count({ where: { userId, createdAt: { gte: eveSince } } }),
  ]);
  return { mock: mock > 0, topic: topic > 0, writing: writing > 0, listening: listening > 0, mistakes: mistakes > 0, vocabulary: vocabulary > 0 };
}

/** Everything the exam plan page needs, or null without an exam date and level. */
export async function loadExamSprint(
  user: { id: string; examDate: Date | null; examLevel: ExamLevel | null; examModules: ExamModulesValue; targetBand: TargetBandValue },
  now = new Date(),
): Promise<ExamSprint | null> {
  if (!user.examDate || !user.examLevel) return null;
  const level = user.examLevel;
  const userId = user.id;

  const [profile, activity, lastOral, last] = await Promise.all([
    loadLearnerProfile(user, now),
    getSprintActivity(userId, user.examDate),
    prisma.oralExam.findFirst({
      where: { userId, OR: [{ topicGeneral: { not: null } }, { topicDetailed: { not: null } }] },
      orderBy: { createdAt: "desc" },
      select: { topicGeneral: true, topicDetailed: true },
    }),
    prisma.examSheet.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } }),
  ]);

  const mistakesList = sheetMistakes(profile.errors);
  const content = last && last.level === level ? sanitizeSheet(last.content, mistakesList.map((m) => m.tag)) : null;
  const daysLeft = daysUntil(user.examDate, now);
  const meta = EXAM_LEVELS.find((l) => l.value === level);

  return {
    level,
    levelLabel: meta ? `${meta.label} (${meta.cefr})` : level,
    examDate: user.examDate.toISOString().slice(0, 10),
    daysLeft,
    stage: sprintStage(daysLeft),
    items: sprintPlan({ modules: user.examModules, level, weakestFirst: weakestFirst(profile.readiness), activity }),
    format: examFormat(level),
    mistakes: mistakesList,
    topic: last?.topic || [lastOral?.topicGeneral, lastOral?.topicDetailed].filter(Boolean).join("\n\n"),
    sheet: last && content ? { content, createdAt: last.createdAt.toISOString(), locale: last.locale, topic: last.topic } : null,
  };
}
