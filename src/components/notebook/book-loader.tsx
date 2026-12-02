"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Pen, X } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { GUIDE_SECTIONS, QUIZ_ANSWERS } from "@/lib/exam-guide";
import {
  LOADER_SECONDS,
  handwritingPath,
  loaderPage,
  loaderProgress,
  loaderSlow,
  loaderStep,
  type LoaderKind,
} from "@/lib/loader";
import { cn } from "@/lib/utils";

/** The right-hand page's lines: where each ends and its baseline (the page is 128 × 144 px, ruled every 16 px). */
const LINES = [
  { end: 110, y: 32 },
  { end: 104, y: 48 },
  { end: 112, y: 64 },
  { end: 98, y: 80 },
  { end: 70, y: 96 },
];
const X0 = 12;

function Writing({ animate }: { animate: boolean }) {
  return (
    <svg viewBox="0 0 128 144" className="absolute inset-0 h-full w-full" aria-hidden>
      {LINES.map((l, i) => (
        <path
          key={i}
          d={handwritingPath(X0, l.end, l.y - 3, i + 1)}
          pathLength={1}
          fill="none"
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn("stroke-ink/80", animate && "book-ink")}
          style={animate ? { animationDelay: `${i * 1.2}s` } : undefined}
        />
      ))}
    </svg>
  );
}

/**
 * An open exercise book: a pen writes the right-hand page; when it's full the
 * page turns to the left and a fresh one starts. `page` (pages turned so far)
 * re-mounts the page, so each one is written from the start.
 */
function OpenBook({ page }: { page: number }) {
  return (
    <div className="relative mx-auto h-36 w-64 [perspective:900px]" aria-hidden>
      {/* Shadow under the book */}
      <div className="absolute -bottom-3 left-6 right-6 h-4 rounded-[50%] bg-ink/10 blur-md" />
      {/* Left page: the pages already written */}
      <div className="book-page absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-l-md border border-r-0 border-rule shadow-[inset_-10px_0_14px_-12px_rgba(30,42,74,0.35)]">
        <span className="absolute inset-y-0 left-3 w-px bg-margin" />
        <div className="opacity-35"><Writing animate={false} /></div>
      </div>
      {/* Right page: being written */}
      <div key={page} className="book-page absolute inset-y-0 right-0 w-1/2 overflow-hidden rounded-r-md border border-l-0 border-rule shadow-[inset_10px_0_14px_-12px_rgba(30,42,74,0.35)]">
        <Writing animate />
        <Pen className="book-pen absolute left-0 top-0 h-4 w-4 text-pen" strokeWidth={2.2} />
      </div>
      {/* The page just finished, turning over to the left */}
      {page > 0 && (
        <div key={`flip-${page}`} className="book-flip absolute inset-y-0 right-0 z-10 w-1/2 [transform-style:preserve-3d]">
          <div className="book-page absolute inset-0 overflow-hidden rounded-r-md border border-l-0 border-rule [backface-visibility:hidden]">
            <Writing animate={false} />
            <span className="book-shade absolute inset-0 bg-ink" />
          </div>
          {/* Its back lands on the left: it looks like the left page, so the turn ends without a jump. */}
          <div className="book-page absolute inset-0 overflow-hidden rounded-l-md border border-r-0 border-rule [backface-visibility:hidden] [transform:rotateY(180deg)]">
            <span className="absolute inset-y-0 left-3 w-px bg-margin" />
            <div className="opacity-35"><Writing animate={false} /></div>
          </div>
        </div>
      )}
      {/* Spine */}
      <div className="absolute inset-y-0 left-1/2 z-20 w-px -translate-x-1/2 bg-ink/25" />
    </div>
  );
}

/** A "myth or fact?" from the exam guide, to read (and answer) while waiting. */
function MeanwhileMyth() {
  const { dict } = useI18n();
  const l = dict.loader;
  const q = dict.tips.quiz;
  const items = useMemo(
    () => GUIDE_SECTIONS.flatMap((s) => dict.tips.section[s.key].quiz.map((it, i) => ({ ...it, fact: QUIZ_ANSWERS[s.key][i] }))),
    [dict],
  );
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<boolean | null>(null);
  // A different statement each time, chosen after mounting (the server render must match the first client one).
  useEffect(() => {
    const id = setTimeout(() => setIndex(Math.floor(Math.random() * items.length)), 0);
    return () => clearTimeout(id);
  }, [items.length]);
  const item = items[index % items.length];
  const right = picked !== null && picked === item.fact;

  return (
    <div className="mt-8 border-t border-rule pt-5 text-left">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{l.meanwhile} · {q.title}</p>
      <p className="mt-2 text-[15px] leading-snug text-ink">{item.q}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {([false, true] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            disabled={picked !== null}
            onClick={() => setPicked(v)}
            aria-pressed={picked === v}
            className={cn(
              "rounded-md border px-3 py-1 text-sm transition-colors",
              picked === v ? "border-ink bg-ink text-paper" : "border-rule text-ink enabled:hover:border-ink",
              picked !== null && picked !== v && "opacity-50",
            )}
          >
            {v ? q.fact : q.myth}
          </button>
        ))}
        {picked !== null && (
          <button
            type="button"
            onClick={() => { setIndex((i) => i + 1); setPicked(null); }}
            className="ml-auto text-sm font-medium text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-marker"
          >
            {l.another} →
          </button>
        )}
      </div>
      {picked !== null && (
        <p className="mt-2 flex items-start gap-1.5 text-sm leading-relaxed">
          {right ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-pen" aria-hidden />}
          <span>
            <span className={cn("font-semibold", right ? "text-ink" : "text-pen")}>{right ? q.right : q.wrong}.</span>{" "}
            <span className="text-ink-soft">{item.why}</span>
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * The wait for a long AI task (a lesson, a quiz, an exam, marking…): the book
 * being written, the steps of the work with a bar, and something to read.
 * `overlay` covers the screen; otherwise it fills the space it's given.
 */
export function BookLoader({ kind, title, hint, overlay = false, meanwhile = true, className }: {
  kind: LoaderKind;
  title: string;
  hint?: React.ReactNode;
  overlay?: boolean;
  /** Show a "myth or fact?" to answer while waiting. */
  meanwhile?: boolean;
  className?: string;
}) {
  const { dict } = useI18n();
  const l = dict.loader;
  const steps = l.steps[kind];
  const seconds = LOADER_SECONDS[kind];
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - start), 250);
    return () => clearInterval(id);
  }, []);

  const step = loaderStep(elapsed, seconds, steps.length);
  const progress = loaderProgress(elapsed, seconds);

  const body = (
    <div className="mx-auto w-full max-w-md text-center">
      <OpenBook page={loaderPage(elapsed)} />
      <div role="status" aria-live="polite">
        <p className="mt-8 font-display text-2xl font-semibold text-ink">{title}</p>
        <p className="sr-only">{steps[step]}</p>
      </div>
      {hint && <p className="mt-1 text-sm leading-relaxed text-ink-soft">{hint}</p>}

      <ol className="mx-auto mt-5 max-w-xs space-y-1.5 text-left text-sm">
        {steps.map((s, i) => (
          <li key={s} className={cn("flex items-center gap-2.5 transition-colors", i < step ? "text-ink-soft" : i === step ? "font-medium text-ink" : "text-ink-soft/60")}>
            <span
              aria-hidden
              className={cn(
                "grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border",
                i < step ? "border-ink bg-ink text-paper" : i === step ? "border-pen" : "border-ink-soft/40",
              )}
            >
              {i < step ? <Check className="h-3 w-3" strokeWidth={3} /> : i === step ? <span className="h-1.5 w-1.5 rounded-full bg-pen motion-safe:animate-pulse" /> : null}
            </span>
            {s}
          </li>
        ))}
      </ol>
      <div className="mx-auto mt-4 h-1 max-w-xs overflow-hidden rounded-full bg-rule" aria-hidden>
        <div className="h-full rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${progress * 100}%` }} />
      </div>
      {loaderSlow(elapsed, seconds) && <p className="mt-2 text-xs text-ink-soft">{l.slow}</p>}

      {meanwhile && <MeanwhileMyth />}
    </div>
  );

  if (!overlay) return <div className={cn("px-4 py-10", className)}>{body}</div>;
  return (
    <div className={cn("fixed inset-0 z-50 overflow-y-auto bg-paper/95 backdrop-blur-sm", className)}>
      <div className="flex min-h-full items-center justify-center px-6 py-10">{body}</div>
    </div>
  );
}
