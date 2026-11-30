import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { consumeAiAssist, getCurrentUser, isProUser } from "@/lib/user";
import { generateJSON } from "@/lib/ai-provider";
import { generateAdaptiveVocabularyPrompt, levelToStartScore, translationLocale } from "@/lib/prompts/vocabulary";
import { LEARNED_BOX } from "@/lib/srs";
import {
  EXTRA_NEW, EXTRA_REVIEW, REINFORCE_GAP_MS, REINFORCE_POOL,
  categoryForRound, cefrForExamLevel, cleanGeneratedCards, interleave, pickRandom,
} from "@/lib/review-rounds";

/**
 * One more round of the daily review ("Another round"): EXTRA_NEW new words —
 * the learner's own unstudied saved words first, then fresh ones generated at
 * their exam level and saved — mixed with a few known words to practise.
 * Known words not yet due don't move between boxes (see reviewOutcome).
 */
export async function POST(req: Request) {
  try {
    const { userId: clerkId } = await auth();
    if (!clerkId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const body = (await req.json().catch(() => ({}))) as { locale?: unknown; round?: unknown };
    const locale = translationLocale(typeof body.locale === "string" ? body.locale : "es");
    const round = typeof body.round === "number" ? body.round : 0;

    const now = new Date();
    const where = { userId: user.id };
    const [fresh, due, learning] = await Promise.all([
      prisma.savedWord.findMany({ where: { ...where, srsBox: 0 }, orderBy: { createdAt: "desc" }, take: EXTRA_NEW }),
      // A backlog of due words goes first: answering them counts as a normal review.
      prisma.savedWord.findMany({ where: { ...where, srsBox: { gt: 0 }, dueAt: { lte: now } }, orderBy: { dueAt: "asc" }, take: EXTRA_REVIEW }),
      prisma.savedWord.findMany({
        where: {
          ...where,
          srsBox: { gt: 0, lt: LEARNED_BOX },
          dueAt: { gt: now },
          lastReviewedAt: { lt: new Date(now.getTime() - REINFORCE_GAP_MS) },
        },
        orderBy: { lastReviewedAt: "desc" },
        take: REINFORCE_POOL,
      }),
    ]);

    let generated: typeof fresh = [];
    let limited = false;
    if (fresh.length < EXTRA_NEW) {
      if (await consumeAiAssist(user.id, isProUser(user))) {
        generated = await generateWords(user.id, user.examLevel, locale, round, EXTRA_NEW - fresh.length);
      } else {
        limited = true;
      }
    }

    const newWords = [...fresh, ...generated];
    if (newWords.length === 0) {
      return NextResponse.json({ error: limited ? "limit" : "generate" }, { status: limited ? 429 : 503 });
    }
    const known = [...due, ...pickRandom(learning, EXTRA_REVIEW - due.length)];

    return NextResponse.json({
      cards: interleave(known, newWords).map((w) => ({
        id: w.id,
        english: w.english,
        translation: w.spanish,
        example: w.example,
        partOfSpeech: w.partOfSpeech ?? "",
        level: w.level,
        notes: w.notes,
        box: w.srsBox,
      })),
      generated: generated.length,
    });
  } catch (err) {
    console.error("Extra review round error:", err);
    return NextResponse.json({ error: "generate" }, { status: 500 });
  }
}

/** New words at the learner's level, saved so spaced repetition can bring them back. */
async function generateWords(userId: string, examLevel: string | null, locale: string, round: number, count: number) {
  try {
    const saved = await prisma.savedWord.findMany({ where: { userId }, select: { english: true }, orderBy: { createdAt: "asc" } });
    const known = saved.map((w) => w.english);
    const cefr = cefrForExamLevel(examLevel);
    const prompt = generateAdaptiveVocabularyPrompt(levelToStartScore(cefr), known, locale, categoryForRound(round));
    const cards = cleanGeneratedCards(await generateJSON(prompt, { temperature: 0.85 }), known, count);
    if (cards.length === 0) return [];
    const words = await prisma.$transaction(
      cards.map((c) =>
        prisma.savedWord.upsert({
          where: { userId_english: { userId, english: c.english } },
          create: { userId, english: c.english, spanish: c.translation, example: c.example, partOfSpeech: c.partOfSpeech, level: cefr },
          update: {},
        }),
      ),
    );
    // A concurrent save of the same word may already be under study.
    return words.filter((w) => w.srsBox === 0);
  } catch (err) {
    console.error("Extra round word generation failed:", err);
    return [];
  }
}
