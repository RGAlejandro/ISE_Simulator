/**
 * The book loader shown during the long AI waits: which step to show and how
 * far the bar goes, from the time elapsed and how long the task usually takes.
 * The steps describe the work in the order it happens; their timing is an
 * estimate, so the last one stays on until the work is really done, and the
 * bar never reaches the end on its own.
 */

export type LoaderKind = "lesson" | "quiz" | "exam" | "reading" | "listening" | "task3" | "task4" | "marking" | "sheet";

/** Usual duration in seconds (the hints already tell the learner these figures). */
export const LOADER_SECONDS: Record<LoaderKind, number> = {
  lesson: 22,
  quiz: 20,
  exam: 30,
  reading: 22,
  listening: 22,
  task3: 20,
  task4: 10,
  marking: 40,
  sheet: 20,
};

/** One page of the book: written in this long, then turned. */
export const PAGE_MS = 7000;
/** The bar's ceiling until the work ends. */
export const MAX_PROGRESS = 0.95;

/** The step being done: the steps share the usual duration; the last one waits for the end. */
export function loaderStep(elapsedMs: number, seconds: number, steps: number): number {
  if (steps <= 1 || seconds <= 0) return 0;
  return Math.min(steps - 1, Math.max(0, Math.floor(elapsedMs / ((seconds * 1000) / steps))));
}

/** 0 → MAX_PROGRESS: about three quarters at the usual duration, then slower and slower. */
export function loaderProgress(elapsedMs: number, seconds: number): number {
  if (seconds <= 0 || elapsedMs <= 0) return 0;
  return MAX_PROGRESS * (1 - Math.exp(-elapsedMs / (seconds * 700)));
}

/** Taking clearly longer than usual: worth saying so. */
export const loaderSlow = (elapsedMs: number, seconds: number) => elapsedMs > seconds * 1500;

/** Pages turned so far (each one written for PAGE_MS). */
export const loaderPage = (elapsedMs: number) => Math.max(0, Math.floor(elapsedMs / PAGE_MS));

/** A handwritten-looking line for the book's page: small waves from x0 to x1 on a baseline. */
export function handwritingPath(x0: number, x1: number, baseline: number, seed: number): string {
  let d = `M${x0} ${baseline}`;
  let x = x0;
  let i = 0;
  while (x < x1) {
    const step = 4 + ((seed + i) % 3);
    const up = 2.5 + ((seed * 7 + i * 3) % 4);
    d += ` q${(step / 2).toFixed(1)} ${(i % 2 ? up : -up).toFixed(1)} ${step} 0`;
    x += step;
    i++;
  }
  return d;
}
