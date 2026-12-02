import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/user";
import {
  LESSON_TYPE,
  checkExercise,
  lessonFocus,
  readLessonFeedback,
  reviewItems,
  type ExerciseResult,
  type LessonExercise,
  type LessonFeedback,
} from "@/lib/teacher";

/**
 * Check a lesson's exercises against the answers that came with it, and answer
 * at once. The teacher's AI review of the wrong answers (accepting the ones
 * that are also right, explaining the rest) comes after, from /review: the
 * learner sees their results without waiting for it.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;

    const session = await prisma.grammarSession.findUnique({ where: { id } });
    if (!session || session.userId !== user.id || session.exerciseType !== LESSON_TYPE) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (session.completedAt) {
      return NextResponse.json({ ...readLessonFeedback(session.feedback), score: session.score });
    }

    const body = (await req.json().catch(() => ({}))) as { answers?: unknown };
    const raw = body.answers && typeof body.answers === "object" ? (body.answers as Record<string, unknown>) : {};
    const exercises = session.questions as unknown as LessonExercise[];
    const answers: Record<string, string> = {};
    for (const e of exercises) answers[e.id] = typeof raw[e.id] === "string" ? (raw[e.id] as string).slice(0, 300) : "";

    const results: ExerciseResult[] = exercises.map((e) => checkExercise(e, answers[e.id]));
    const toReview = lessonFocus(session.focus) !== null && reviewItems(exercises, results).length > 0;
    const feedback: LessonFeedback = { results, comment: "", review: toReview ? "pending" : "none" };
    const score = results.filter((r) => r.ok).length;

    await prisma.grammarSession.update({
      where: { id },
      data: { responses: answers, feedback: JSON.parse(JSON.stringify(feedback)), score, completedAt: new Date() },
    });
    return NextResponse.json({ ...feedback, score });
  } catch (err) {
    console.error("[teacher] complete error:", err);
    return NextResponse.json({ error: "Failed to check the lesson" }, { status: 500 });
  }
}
