import { NextResponse } from "next/server";
import { generateJSON } from "@/lib/ai-provider";
import { prisma } from "@/lib/prisma";
import { consumeAiAssist, getCurrentUser, isProUser } from "@/lib/user";
import { EXAM_LEVELS } from "@/lib/constants";
import { daysUntil } from "@/lib/study-plan";
import { loadLearnerProfile } from "@/lib/learner-profile-server";
import { MAX_SHEETS_PER_DAY, MAX_TOPIC_CHARS, sanitizeSheet, sheetMistakes, type ExamSheet } from "@/lib/exam-sprint";
import { examSheetPrompt } from "@/lib/prompts/exam-sheet";

const LOCALES = new Set(["es", "en", "fr"]);

/** Write (and keep) the AI part of the learner's cheat sheet. Pro only. */
export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isProUser(user)) return NextResponse.json({ error: "Pro only", code: "pro" }, { status: 403 });
    if (!user.examLevel || !user.examDate) return NextResponse.json({ error: "No exam goal", code: "goal" }, { status: 400 });

    const body = (await req.json().catch(() => ({}))) as { locale?: unknown; topic?: unknown };
    const locale = typeof body.locale === "string" && LOCALES.has(body.locale) ? body.locale : "es";
    const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, MAX_TOPIC_CHARS) : "";

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const madeToday = await prisma.examSheet.count({ where: { userId: user.id, createdAt: { gte: today } } });
    if (madeToday >= MAX_SHEETS_PER_DAY || !(await consumeAiAssist(user.id, true))) {
      return NextResponse.json({ error: "limit", code: "limit" }, { status: 429 });
    }

    const profile = await loadLearnerProfile(user);
    const mistakes = sheetMistakes(profile.errors);
    const prompt = examSheetPrompt({
      level: user.examLevel,
      cefr: EXAM_LEVELS.find((l) => l.value === user.examLevel)?.cefr ?? "",
      daysLeft: daysUntil(user.examDate),
      locale,
      topic,
      mistakes,
      weaknesses: profile.weaknesses,
      criteria: profile.criteria,
    });
    const tags = mistakes.map((m) => m.tag);
    let lastError: unknown = null;
    const attempt = (opts: Parameters<typeof generateJSON>[1]) =>
      generateJSON(prompt, opts).then((raw) => sanitizeSheet(raw, tags), (err) => {
        lastError = err;
        return null;
      });
    const sheet: ExamSheet | null = (await attempt({ temperature: 0.5, prefer: "gemini" })) ?? (await attempt({ temperature: 0.6 }));
    if (!sheet) {
      const unavailable = lastError instanceof Error && lastError.message.includes("No AI provider");
      if (!unavailable) console.error("[exam-plan] sheet error:", lastError);
      return NextResponse.json({ error: "Couldn't write the sheet", code: unavailable ? "unavailable" : "generate" }, { status: 503 });
    }
    if (!topic) {
      sheet.topicQuestions = [];
      sheet.topicRisks = [];
    }

    const saved = await prisma.examSheet.create({
      data: { userId: user.id, level: user.examLevel, locale, topic, content: JSON.parse(JSON.stringify(sheet)) },
    });
    return NextResponse.json({ sheet, createdAt: saved.createdAt.toISOString(), locale, topic });
  } catch (err) {
    console.error("[exam-plan] sheet error:", err);
    return NextResponse.json({ error: "Couldn't write the sheet", code: "generate" }, { status: 500 });
  }
}
