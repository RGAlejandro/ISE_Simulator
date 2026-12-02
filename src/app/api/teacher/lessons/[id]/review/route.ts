import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateJSON } from "@/lib/ai-provider";
import { consumeAiAssist, getCurrentUser, isProUser } from "@/lib/user";
import {
  LESSON_TYPE,
  applyReview,
  lessonFocus,
  readLessonFeedback,
  reviewItems,
  type LessonExercise,
  type LessonFeedback,
  type TeacherLesson,
} from "@/lib/teacher";
import { teacherReviewPrompt } from "@/lib/prompts/teacher";

const json = (v: unknown) => JSON.parse(JSON.stringify(v));

/**
 * The teacher's review of a checked lesson's wrong answers (one AI call,
 * ~10 s): an answer that is also right is accepted, the rest get a personal
 * explanation, and the teacher closes with a comment. Runs once per lesson:
 * the first call claims it; later or parallel calls get the lesson as it is.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;

    const session = await prisma.grammarSession.findUnique({ where: { id } });
    if (!session || session.userId !== user.id || session.exerciseType !== LESSON_TYPE || !session.completedAt) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    const feedback = readLessonFeedback(session.feedback);
    if (!feedback) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (feedback.review !== "pending") return NextResponse.json({ ...feedback, score: session.score });

    // Claim the review so a second tab or a double call doesn't pay for it twice.
    const claimed = await prisma.grammarSession.updateMany({
      where: { id, feedback: { path: ["review"], equals: "pending" } },
      data: { feedback: json({ ...feedback, review: "running" }) },
    });
    if (claimed.count === 0) return NextResponse.json({ ...feedback, review: "running", score: session.score });

    const finish = async (f: LessonFeedback) => {
      const score = f.results.filter((r) => r.ok).length;
      await prisma.grammarSession.update({ where: { id }, data: { feedback: json(f), score } });
      return NextResponse.json({ ...f, score });
    };

    const exercises = session.questions as unknown as LessonExercise[];
    const items = reviewItems(exercises, feedback.results);
    const focus = lessonFocus(session.focus);
    if (items.length === 0 || !focus || !(await consumeAiAssist(user.id, isProUser(user)))) {
      return finish({ ...feedback, review: "none" });
    }

    const body = (await req.json().catch(() => ({}))) as { locale?: unknown };
    const locale = typeof body.locale === "string" ? body.locale : "es";
    const lesson = session.lesson as unknown as TeacherLesson | null;
    const prompt = teacherReviewPrompt({
      topic: focus,
      locale,
      items,
      mistakes: lesson?.mistakes ?? [],
      score: feedback.results.filter((r) => r.ok).length,
      total: feedback.results.length,
    });
    // Gemini first: slower but its explanations are the accurate, personal ones.
    const review = await generateJSON(prompt, { temperature: 0.2, prefer: "gemini" }).catch(() => null);
    if (!review) return finish({ ...feedback, review: "none" });
    const { results, comment } = applyReview(feedback.results, review, new Set(items.map((i) => i.id)));
    return finish({ results, comment, review: "done" });
  } catch (err) {
    console.error("[teacher] review error:", err);
    // Leave the standard explanations; the lesson is already marked.
    const { id } = await params;
    const session = await prisma.grammarSession.findUnique({ where: { id } }).catch(() => null);
    const feedback = readLessonFeedback(session?.feedback);
    if (feedback?.review === "running") {
      await prisma.grammarSession.update({ where: { id }, data: { feedback: json({ ...feedback, review: "none" }) } }).catch(() => null);
    }
    return NextResponse.json({ error: "Failed to review the lesson" }, { status: 500 });
  }
}
