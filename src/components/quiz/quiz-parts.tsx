"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n/language-provider";
import { BookLoader } from "@/components/notebook/book-loader";
import { useTagLabel } from "@/components/teacher/teacher-parts";
import type { QuizSource } from "@/lib/quiz";

/** Make a quiz and open it. */
export function useStartQuiz() {
  const router = useRouter();
  const { dict, locale } = useI18n();
  const tq = dict.quiz;
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (starting) return;
    setStarting(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.code === "DAILY_LIMIT" ? tq.limitReached : data.code === "AI_LIMIT" ? tq.aiLimit : data.code === "NO_MISTAKES" ? tq.empty : tq.error,
        );
      }
      router.push(`/quiz/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : tq.error);
      setStarting(false);
    }
  };

  return { start, starting, error };
}

/** Full-page wait while the questions are written (~20 s). */
export function QuizLoading() {
  const { dict } = useI18n();
  return <BookLoader overlay kind="quiz" title={dict.quiz.preparing} hint={dict.quiz.preparingHint} />;
}

/** "From your writing · 18 Nov", "From the Teacher · Prepositions"… */
export function useSourceLine() {
  const { t, locale } = useI18n();
  const tag = useTagLabel();
  return (q: { source: QuizSource; date: string; topic: string }) => {
    const date = new Date(q.date).toLocaleDateString(locale, { day: "numeric", month: "short" });
    return t(`quiz.from.${q.source}`, { date, topic: q.topic ? tag(q.topic) : "" });
  };
}

/** "___" drawn as a blank line. */
export function WithGaps({ text }: { text: string }) {
  return (
    <>
      {text.split(/_{3,}/).map((part, i, all) => (
        <span key={i}>
          {part}
          {i < all.length - 1 && <span aria-label="___" className="mx-1 inline-block w-16 border-b-2 border-ink-soft align-baseline" />}
        </span>
      ))}
    </>
  );
}
