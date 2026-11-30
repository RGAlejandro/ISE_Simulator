"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { spinPath } from "@/lib/writing-roulette";
import { cn } from "@/lib/utils";

export interface Reel {
  label: string;
  options: string[];
  /** The option it stops on (chosen beforehand). */
  target: string;
}

/** Pause on the result before the task starts generating. */
const SHOW_RESULT_MS = 1100;
/** Ticks per reel (a fixed length, however many options): about 2.4 s, and 3.4 s for the second. */
const STEPS = 18;
const EXTRA_STEPS = 7;

/**
 * Slot-machine reels for the Writing Lab "Roulette": each one spins through
 * its options and slows down onto the target, one after the other, then
 * `onDone` fires. With reduced motion the result shows straight away.
 */
export function Roulette({ reels, resultLabel, onDone }: { reels: Reel[]; resultLabel: string; onDone: () => void }) {
  const [shown, setShown] = useState<number[]>(() => reels.map((r) => Math.max(0, r.options.indexOf(r.target))));
  const [stopped, setStopped] = useState<boolean[]>(() => reels.map(() => false));
  const doneRef = useRef(onDone);
  // The reels are fixed for one spin; only the latest callback matters.
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let finishAt = 0;

    reels.forEach((reel, r) => {
      const target = Math.max(0, reel.options.indexOf(reel.target));
      if (reduced) {
        timers.push(setTimeout(() => setStopped((s) => s.map((v, i) => (i === r ? true : v))), 0));
        return;
      }
      // Start exactly `steps` before the target, so every spin lasts the same with 8 or 24 options.
      const steps = STEPS + r * EXTRA_STEPS;
      const { path, delays } = spinPath(reel.options.length, target, target - steps, { minSteps: steps, slow: 380 });
      let at = 0;
      path.forEach((idx, k) => {
        timers.push(setTimeout(() => setShown((s) => s.map((v, i) => (i === r ? idx : v))), at));
        at += delays[k];
      });
      timers.push(setTimeout(() => setStopped((s) => s.map((v, i) => (i === r ? true : v))), at));
      finishAt = Math.max(finishAt, at);
    });
    timers.push(setTimeout(() => doneRef.current(), finishAt + SHOW_RESULT_MS));
    return () => timers.forEach(clearTimeout);
    // One spin per mount: the parent remounts the roulette for a new spin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allStopped = stopped.every(Boolean);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-8 text-center" aria-live="polite">
      <div className="grid w-full max-w-xl gap-4 sm:grid-cols-2">
        {reels.map((reel, r) => {
          const n = reel.options.length;
          const at = shown[r];
          const near = (d: number) => reel.options[(at + d + n) % n];
          return (
            <div key={reel.label} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-zinc-500">{reel.label}</p>
              <div
                className={cn(
                  "relative overflow-hidden rounded-xl border-2 bg-white dark:bg-zinc-950 transition-colors duration-300",
                  stopped[r] ? "border-blue-500 shadow-[0_0_0_4px_rgba(59,130,246,0.15)]" : "border-zinc-200 dark:border-zinc-700",
                )}
              >
                {/* The neighbours fade in and out like a real reel. */}
                <p aria-hidden className="truncate px-3 pt-2 text-xs text-zinc-400/70">{n > 2 ? near(-1) : " "}</p>
                <p
                  className={cn(
                    "truncate px-3 py-2 font-display text-lg font-semibold sm:text-xl",
                    stopped[r] ? "text-blue-700 dark:text-blue-300" : "text-zinc-900 dark:text-zinc-100",
                  )}
                  {...(stopped[r] ? {} : { "aria-hidden": true })}
                >
                  {reel.options[at]}
                </p>
                <p aria-hidden className="truncate px-3 pb-2 text-xs text-zinc-400/70">{n > 1 ? near(1) : " "}</p>
                <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-white dark:from-zinc-950" />
                <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-white dark:from-zinc-950" />
              </div>
            </div>
          );
        })}
      </div>
      <p className={cn("inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-300 transition-opacity duration-300", allStopped ? "opacity-100" : "opacity-0")}>
        <Sparkles className="h-4 w-4" /> {resultLabel}
      </p>
    </div>
  );
}
