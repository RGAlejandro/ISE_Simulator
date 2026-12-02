"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n/language-provider";
import { BookLoader } from "@/components/notebook/book-loader";
import { TOPIC_PREFIX, type TeachableTag } from "@/lib/teacher";

/** The error tag's name in the learner's language ("Preposiciones"). */
export function useTagLabel() {
  const { dict } = useI18n();
  // A lesson on a free topic (from the tutor) stores "topic:<title>": its title is the label.
  return (tag: string) => (tag.startsWith(TOPIC_PREFIX) ? tag.slice(TOPIC_PREFIX.length) : (dict.writing.tags as Record<string, string>)[tag] ?? tag);
}

/** What to start a lesson on: an error tag, or (Pro, from the tutor) a free topic with the learner's question. */
export type LessonRequest = TeachableTag | { topic: string; question?: string; focus?: TeachableTag | null };

/** Start a lesson on `focus` and open it. */
export function useStartLesson() {
  const router = useRouter();
  const { dict, locale } = useI18n();
  const tc = dict.teacher;
  const label = useTagLabel();
  const [starting, setStarting] = useState<LessonRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async (req: LessonRequest) => {
    if (starting) return;
    setStarting(req);
    setError(null);
    try {
      const res = await fetch("/api/teacher/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(typeof req === "string" ? { focus: req, locale } : { focus: req.focus ?? undefined, topic: req.topic, question: req.question, locale }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.code === "DAILY_LIMIT" ? tc.limitReached : data.code === "AI_LIMIT" ? tc.aiLimit : data.code === "PRO" ? tc.topicPro : tc.error,
        );
      }
      router.push(`/grammar/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : tc.error);
      setStarting(null);
    }
  };

  /** What is being prepared, for the loading screen. */
  const startingLabel = starting === null ? null : typeof starting === "string" ? label(starting) : starting.topic;
  return { start, starting, startingLabel, error };
}

/** Full-page wait while the lesson is written (~20 s). */
/** Full-screen wait while a lesson is written (about 20 seconds). */
export function LessonLoading({ topic }: { topic: string }) {
  const { t, dict } = useI18n();
  return <BookLoader overlay kind="lesson" title={dict.teacher.preparing} hint={t("teacher.preparingHint", { topic: topic.toLowerCase() })} />;
}
