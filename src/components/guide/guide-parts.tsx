"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { AnnotatedText, type AnnotationRef } from "@/components/writing/annotated-text";
import { useTagLabel } from "@/components/teacher/teacher-parts";
import {
  GUIDE_EXAMPLES,
  ORAL_EXAMPLES,
  QUIZ_ANSWERS,
  locateMistakes,
  scrollProgress,
  type GuideSectionKey,
  type TimelineStep,
} from "@/lib/exam-guide";
import { GENRE_GUIDE } from "@/lib/exam-sprint";
import { cn } from "@/lib/utils";

export const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft";

/**
 * One module of the exam as a timeline. The rail fills and the clock moves on
 * as the reader scrolls through it; each task links to the tips that explain it.
 */
export function ExamTimeline({ title, steps, words, mine }: {
  title: string;
  steps: TimelineStep[];
  /** Word ranges for the two writings. */
  words?: { task3: { min: number; max: number }; task4: { min: number; max: number } };
  /** The module the learner still has to pass. */
  mine?: boolean;
}) {
  const { dict, t } = useI18n();
  const tl = dict.tips.timeline;
  const ref = useRef<HTMLOListElement>(null);
  const [progress, setProgress] = useState(0);
  const total = steps.at(-1)?.to ?? 0;
  const longest = Math.max(1, ...steps.map((s) => s.to - s.from));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      setProgress(scrollProgress(r.top, r.height, window.innerHeight));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  const detail = (s: TimelineStep) =>
    s.key === "task3" && words ? t("tips.timeline.detail.task3", words.task3)
      : s.key === "task4" && words ? t("tips.timeline.detail.task4", words.task4)
      : tl.detail[s.key];

  return (
    <div className="min-w-0">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-display text-xl font-semibold text-ink">
          {title}
          {mine && <span className="ml-2 rounded-[3px] bg-marker/50 px-1.5 py-px align-middle font-mono text-[10px] font-bold uppercase text-ink">{dict.tips.personal.goal}</span>}
        </p>
        <p className="font-display text-ink-soft tabular-nums" aria-hidden>
          <span className="text-2xl font-semibold text-ink">{Math.round(progress * total)}</span>
          <span className="text-sm"> / {t("tips.timeline.total", { n: total })}</span>
        </p>
      </div>
      <ol ref={ref} className="relative">
        <span aria-hidden className="absolute bottom-3 left-[5px] top-2 w-0.5 bg-rule" />
        <span
          aria-hidden
          className="absolute left-[5px] top-2 w-0.5 bg-ink motion-safe:transition-[height] motion-safe:duration-150"
          style={{ height: `calc((100% - 1.25rem) * ${progress})` }}
        />
        {steps.map((s, i) => {
          const reached = progress >= (i + 0.35) / steps.length;
          const minutes = s.to - s.from;
          return (
            <li key={s.key} className="relative pb-6 pl-8 last:pb-0">
              <span
                aria-hidden
                className={cn(
                  "absolute left-0 top-1.5 h-3 w-3 rounded-full border-2 motion-safe:transition-colors",
                  reached ? "border-ink bg-ink" : "border-ink-soft/50 bg-paper",
                )}
              />
              <p className={cn(eyebrow, "tabular-nums")}>{t("tips.timeline.range", { from: s.from, to: s.to })}</p>
              <p className="font-display text-lg font-semibold leading-snug text-ink">{tl.task[s.key]}</p>
              <span aria-hidden className="mt-1.5 block h-1 max-w-[12rem] rounded-full bg-ink/15" style={{ width: `${(minutes / longest) * 100}%` }} />
              <p className="mt-1.5 text-sm leading-snug text-ink-soft">{detail(s)}</p>
              {s.section && (
                <a href={`#${s.section}`} className="mt-1 inline-block text-xs font-medium text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-marker">
                  {tl.see} ↓
                </a>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** "Myth or fact?": three statements; once all are answered the section counts as read. */
export function MythQuiz({ sectionKey, onDone }: { sectionKey: GuideSectionKey; onDone: () => void }) {
  const { dict } = useI18n();
  const q = dict.tips.quiz;
  const items = dict.tips.section[sectionKey].quiz;
  const answers = QUIZ_ANSWERS[sectionKey];
  const [picked, setPicked] = useState<(boolean | null)[]>(() => items.map(() => null));

  const pick = (i: number, value: boolean) => {
    if (picked[i] !== null) return;
    const next = picked.map((p, j) => (j === i ? value : p));
    setPicked(next);
    if (next.every((p) => p !== null)) onDone();
  };

  return (
    <div className="mt-8">
      <p className={cn(eyebrow, "mb-2")}>{q.title}</p>
      <ol className="divide-y divide-rule border-y border-rule">
        {items.map((item, i) => {
          const choice = picked[i];
          const right = choice !== null && choice === answers[i];
          return (
            <li key={i} className="space-y-2 py-3">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <p className="min-w-0 flex-1 text-[15px] text-ink">{item.q}</p>
                <div className="flex shrink-0 gap-1.5" role="group" aria-label={item.q}>
                  {([false, true] as const).map((v) => (
                    <button
                      key={String(v)}
                      type="button"
                      onClick={() => pick(i, v)}
                      disabled={choice !== null}
                      aria-pressed={choice === v}
                      className={cn(
                        "rounded-md border px-3 py-1 text-sm transition-colors",
                        choice === v ? "border-ink bg-ink text-paper" : "border-rule text-ink enabled:hover:border-ink",
                        choice !== null && choice !== v && "opacity-50",
                      )}
                    >
                      {v ? q.fact : q.myth}
                    </button>
                  ))}
                </div>
              </div>
              {choice !== null && (
                <p className="flex items-start gap-2 text-sm leading-relaxed" role="status">
                  {right ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-pen" aria-hidden />}
                  <span>
                    <span className={cn("font-semibold", right ? "text-ink" : "text-pen")}>{right ? q.right : q.wrong}.</span>{" "}
                    <span className="text-ink-soft">{item.why}</span>
                  </span>
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function BeforeAfterTabs({ value, onChange }: { value: "before" | "after"; onChange: (v: "before" | "after") => void }) {
  const { dict } = useI18n();
  const e = dict.tips.example;
  return (
    <div className="inline-flex rounded-md border border-rule p-0.5" role="tablist">
      {(["before", "after"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={value === v}
          onClick={() => onChange(v)}
          className={cn("rounded px-3 py-1 text-sm transition-colors", value === v ? "bg-ink text-paper" : "text-ink hover:bg-ink/5")}
        >
          {e[v]}
        </button>
      ))}
    </div>
  );
}

/** A short text before (mistakes marked as in the Writing Lab) and after correction. */
export function WritingExample({ exampleKey }: { exampleKey: keyof typeof GUIDE_EXAMPLES }) {
  const { dict } = useI18n();
  const tagLabel = useTagLabel();
  const e = dict.tips.example;
  const ex = GUIDE_EXAMPLES[exampleKey];
  const notes = dict.tips.examples[exampleKey].notes;
  const issues = useMemo(() => locateMistakes(ex.before, ex.mistakes, notes), [ex, notes]);
  const [view, setView] = useState<"before" | "after">("before");
  const [selected, setSelected] = useState<AnnotationRef | null>(null);
  const issue = selected?.kind === "issue" ? issues[selected.index] : null;

  return (
    <div className="mt-8 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={eyebrow}>{e.title}</p>
        <BeforeAfterTabs value={view} onChange={setView} />
      </div>
      <div className="border-l-2 border-rule pl-4">
        {view === "before" ? (
          <>
            <AnnotatedText text={ex.before} issues={issues} upgrades={[]} selected={selected} onSelect={setSelected} />
            {issue ? (
              <div className="mt-3 space-y-1 border-l-2 border-pen pl-3 text-sm" role="status">
                <p>
                  <span className="text-pen line-through decoration-pen/70">{issue.quote}</span>
                  <span className="text-ink-soft"> → </span>
                  <span className="font-medium text-ink">{issue.correction}</span>
                  <span className="ml-2 text-xs text-ink-soft">{tagLabel(issue.tag)}</span>
                </p>
                <p className="text-ink-soft">{issue.explanation}</p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-ink-soft">{e.hint}</p>
            )}
          </>
        ) : (
          <>
            <p className="font-serif text-[15px] leading-8 text-ink sm:text-base">{ex.after}</p>
            <p className="mt-3 text-xs text-ink-soft">{e.afterNote}</p>
          </>
        )}
      </div>
    </div>
  );
}

/** An examiner's question with a weak answer and one worth marks. */
export function OralExample({ exampleKey }: { exampleKey: keyof typeof ORAL_EXAMPLES }) {
  const { dict } = useI18n();
  const e = dict.tips.example;
  const ex = ORAL_EXAMPLES[exampleKey];
  return (
    <div className="mt-8 space-y-3">
      <p className={eyebrow}>{e.title}</p>
      <p className="text-[15px] text-ink">
        <span className="text-ink-soft">{e.examiner}: </span>
        <em>{ex.question}</em>
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="border-l-2 border-pen pl-3">
          <p className={cn(eyebrow, "text-pen")}>{e.before}</p>
          <p className="mt-1 font-serif text-[15px] leading-7 text-ink">“{ex.before}”</p>
        </div>
        <div className="border-l-2 border-ink pl-3">
          <p className={eyebrow}>{e.after}</p>
          <p className="mt-1 font-serif text-[15px] leading-7 text-ink">“{ex.after}”</p>
        </div>
      </div>
      <p className="text-sm text-ink-soft">{dict.tips.examples[exampleKey].why}</p>
    </div>
  );
}

/** How to build each writing genre of the level (structures in English, the language of the exam). */
export function GenreGuide({ genres }: { genres: string[] }) {
  const known = genres.filter((g) => GENRE_GUIDE[g]);
  return (
    <ul className="grid gap-x-10 border-t border-rule md:grid-cols-2">
      {known.map((g) => (
        <li key={g} className="border-b border-rule py-3 text-sm">
          <p className="font-semibold capitalize text-ink">{g}</p>
          <p className="mt-0.5 leading-relaxed text-ink-soft">{GENRE_GUIDE[g]}</p>
        </li>
      ))}
    </ul>
  );
}
