import { NextResponse } from "next/server";
import { generateJSON } from "@/lib/ai-provider";
import { prisma } from "@/lib/prisma";
import { consumeAiAssist, getCurrentUser, isProUser } from "@/lib/user";
import { MAX_REPORTS_PER_DAY, MIN_REPORT_EVIDENCE, sanitizeReport, type LearnerReport } from "@/lib/learner-profile";
import { loadLearnerProfile } from "@/lib/learner-profile-server";
import { learnerReportPrompt } from "@/lib/prompts/learner-report";

const LOCALES = new Set(["es", "en", "fr"]);

/** Write (and keep) a new AI diagnosis from the learner's marked work. Pro only. */
export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isProUser(user)) return NextResponse.json({ error: "Pro only", code: "pro" }, { status: 403 });

    const body = (await req.json().catch(() => ({}))) as { locale?: unknown };
    const locale = typeof body.locale === "string" && LOCALES.has(body.locale) ? body.locale : "es";

    const profile = await loadLearnerProfile(user);
    if (profile.evidence < MIN_REPORT_EVIDENCE) {
      return NextResponse.json({ error: "Not enough marked work", code: "evidence" }, { status: 400 });
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const madeToday = await prisma.learnerReport.count({ where: { userId: user.id, createdAt: { gte: today } } });
    if (madeToday >= MAX_REPORTS_PER_DAY || !(await consumeAiAssist(user.id, true))) {
      return NextResponse.json({ error: "limit", code: "limit" }, { status: 429 });
    }

    const prompt = learnerReportPrompt(profile, locale);
    let lastError: unknown = null;
    const attempt = (opts: Parameters<typeof generateJSON>[1]) =>
      generateJSON(prompt, opts).then(sanitizeReport, (err) => {
        lastError = err;
        return null;
      });
    // Gemini first: it follows "only what the data shows" more closely.
    const report: LearnerReport | null = (await attempt({ temperature: 0.4, prefer: "gemini" })) ?? (await attempt({ temperature: 0.5 }));
    if (!report) {
      const unavailable = lastError instanceof Error && lastError.message.includes("No AI provider");
      if (!unavailable) console.error("[diagnosis] report error:", lastError);
      return NextResponse.json({ error: "Couldn't write the report", code: unavailable ? "unavailable" : "generate" }, { status: 503 });
    }

    const saved = await prisma.learnerReport.create({
      data: { userId: user.id, level: profile.level, locale, evidence: profile.evidence, content: JSON.parse(JSON.stringify(report)) },
    });
    return NextResponse.json({ report, createdAt: saved.createdAt.toISOString(), evidence: saved.evidence, locale, level: saved.level });
  } catch (err) {
    console.error("[diagnosis] report error:", err);
    return NextResponse.json({ error: "Couldn't write the report", code: "generate" }, { status: 500 });
  }
}
