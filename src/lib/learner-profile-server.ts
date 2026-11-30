import { prisma } from "@/lib/prisma";
import { EXAM_LEVELS } from "@/lib/constants";
import { getReadiness, loadReadinessEvidence } from "@/lib/readiness-server";
import { SKILLS, type ExamModulesValue, type Skill, type TargetBandValue } from "@/lib/readiness";
import { LEARNED_BOX } from "@/lib/srs";
import { daysUntil } from "@/lib/study-plan";
import { LESSON_TYPE } from "@/lib/teacher";
import { criterionTrends, errorOverview, errorsAfter, profilePoints, type LearnerProfile, type ProfileDraft } from "@/lib/learner-profile";
import type { WritingEvaluation } from "@/types";

/** First drafts analysed, at most (same window as the Teacher). */
const DRAFTS = 40;
const LESSONS = 8;
const ORAL_FEEDBACK = 9;
const EXAMINER_NOTES = 6;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Unique non-empty strings from the markers' lists, in order, at most `max`. */
function notes(lists: unknown[], max: number): string[] {
  const out: string[] = [];
  for (const list of lists) {
    for (const s of Array.isArray(list) ? list : []) {
      if (typeof s !== "string" || !s.trim()) continue;
      const v = clip(s.replace(/\s+/g, " ").trim(), 220);
      if (!out.includes(v)) out.push(v);
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** Everything the diagnosis page and the AI report are built from. */
export async function loadLearnerProfile(
  user: { id: string; examDate: Date | null; examModules: ExamModulesValue; targetBand: TargetBandValue },
  now = new Date(),
): Promise<LearnerProfile> {
  const { level, report } = await getReadiness(user.id, { now });
  const [evidence, drafts, lessons, oral, saved, learned, struggling] = await Promise.all([
    level ? loadReadinessEvidence(user.id, level) : Promise.resolve({ observations: [], criteria: [] }),
    prisma.writingDraft.findMany({
      // Rewrites repeat the first draft's mistakes; hidden (deleted) practices don't count.
      where: { version: 1, practice: { userId: user.id, hiddenAt: null } },
      orderBy: { createdAt: "desc" },
      take: DRAFTS,
      select: { feedback: true, wordCount: true, createdAt: true },
    }),
    prisma.grammarSession.findMany({
      where: { userId: user.id, exerciseType: LESSON_TYPE, completedAt: { not: null } },
      orderBy: { completedAt: "desc" },
      take: LESSONS,
      select: { focus: true, score: true, questions: true, completedAt: true },
    }),
    prisma.oralFeedback.findMany({
      where: { exam: { userId: user.id, status: "EVALUATED", hiddenAt: null } },
      orderBy: { createdAt: "desc" },
      take: ORAL_FEEDBACK,
      select: { feedback: true },
    }),
    prisma.savedWord.count({ where: { userId: user.id } }),
    prisma.savedWord.count({ where: { userId: user.id, srsBox: { gte: LEARNED_BOX } } }),
    prisma.savedWord.findMany({
      where: { userId: user.id, reviewCount: { gte: 3 }, srsBox: { lte: 1 } },
      orderBy: [{ lapses: "desc" }, { reviewCount: "desc" }],
      take: 12,
      select: { english: true },
    }),
  ]);

  const marked: ProfileDraft[] = drafts
    .map((d) => ({ createdAt: d.createdAt, wordCount: d.wordCount, feedback: d.feedback as unknown as WritingEvaluation }))
    .filter((d) => Array.isArray(d.feedback?.issues));

  const errors = errorOverview(marked);
  const criteria = report ? criterionTrends(evidence.criteria, report.criteria) : [];
  const { strengths, weaknesses } = profilePoints({ report, criteria, errors });

  const evidenceBySkill = Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<Skill, number>;
  for (const o of evidence.observations) evidenceBySkill[o.skill]++;
  const total = (q: unknown) => (Array.isArray(q) ? q.length : 0);

  return {
    level,
    cefr: EXAM_LEVELS.find((l) => l.value === level)?.cefr ?? null,
    goal: {
      examDate: user.examDate ? user.examDate.toISOString().slice(0, 10) : null,
      daysLeft: user.examDate ? daysUntil(user.examDate, now) : null,
      modules: user.examModules,
      target: user.targetBand,
    },
    evidence: evidence.observations.length,
    evidenceBySkill,
    readiness: report,
    errors,
    criteria,
    strengths,
    weaknesses,
    lessons: lessons.flatMap((l) => {
      if (!l.focus || !l.completedAt) return [];
      const since = errorsAfter(marked, l.focus, l.completedAt);
      return [{ tag: l.focus, date: l.completedAt.toISOString(), score: l.score ?? 0, total: total(l.questions), errorsSince: since.errors, textsSince: since.texts }];
    }),
    examiner: {
      writingStrengths: notes(marked.map((d) => d.feedback.strengths), EXAMINER_NOTES),
      writingNextSteps: notes(marked.map((d) => d.feedback.nextSteps), EXAMINER_NOTES),
      oralSuggestions: notes(oral.map((f) => (f.feedback as { suggestions?: unknown } | null)?.suggestions), EXAMINER_NOTES),
    },
    vocabulary: { saved, learned, struggling: struggling.map((w) => w.english) },
  };
}
