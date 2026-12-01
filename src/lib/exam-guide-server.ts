import { prisma } from "@/lib/prisma";
import { errorOverview, type ProfileDraft } from "@/lib/learner-profile";
import { sheetMistakes, type SheetMistake } from "@/lib/exam-sprint";
import { daysUntil } from "@/lib/study-plan";
import type { ExamModulesValue } from "@/lib/readiness";
import type { ExamLevel, WritingEvaluation } from "@/types";

/** How many first drafts the guide looks at to find the learner's most repeated mistake. */
const DRAFTS = 20;

export interface GuidePersonal {
  level: ExamLevel | null;
  modules: ExamModulesValue;
  examDate: string | null;
  daysLeft: number | null;
  /** The mistake that keeps coming back in the learner's writings, if any. */
  mistake: SheetMistake | null;
}

/** What the exam guide adapts to for a signed-in learner. */
export async function loadGuidePersonal(
  user: { id: string; examLevel: ExamLevel | null; examModules: ExamModulesValue; examDate: Date | null },
  now = new Date(),
): Promise<GuidePersonal> {
  const drafts = await prisma.writingDraft.findMany({
    where: { version: 1, practice: { userId: user.id, hiddenAt: null } },
    orderBy: { createdAt: "desc" },
    take: DRAFTS,
    select: { feedback: true, wordCount: true, createdAt: true },
  });
  const marked: ProfileDraft[] = drafts
    .map((d) => ({ createdAt: d.createdAt, wordCount: d.wordCount, feedback: d.feedback as unknown as WritingEvaluation }))
    .filter((d) => Array.isArray(d.feedback?.issues));
  const daysLeft = user.examDate ? daysUntil(user.examDate, now) : null;
  return {
    level: user.examLevel,
    modules: user.examModules,
    examDate: user.examDate && daysLeft !== null && daysLeft >= 0 ? user.examDate.toISOString().slice(0, 10) : null,
    daysLeft: daysLeft !== null && daysLeft >= 0 ? daysLeft : null,
    mistake: sheetMistakes(errorOverview(marked))[0] ?? null,
  };
}
