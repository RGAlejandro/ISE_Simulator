"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Camera, Check, FileText, GraduationCap, LineChart, MessageCircle, Mic, Pause, PenTool, Play, Video, type LucideIcon } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { Stamp } from "@/components/notebook/notebook";
import { FREE_CHAT_DAILY_LIMIT } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * "Pro in action": what each Pro feature does, as a short animated mock of the
 * real screen (no video to load). Each demo plays step by step, then the next
 * one starts; a click on a tab stays on that demo. Paused off screen, and shown
 * complete and still for readers who ask for reduced motion.
 */

export type DemoKey = "tutor" | "writing" | "readiness" | "live" | "official" | "photos";

export const DEMOS: { key: DemoKey; icon: LucideIcon; steps: number }[] = [
  { key: "tutor", icon: MessageCircle, steps: 6 },
  { key: "writing", icon: PenTool, steps: 5 },
  { key: "readiness", icon: LineChart, steps: 5 },
  { key: "live", icon: Mic, steps: 5 },
  { key: "official", icon: FileText, steps: 4 },
  { key: "photos", icon: Camera, steps: 5 },
];
const STEP_MS = 1400;
const HOLD_MS = 3200;

const motionQuery = "(prefers-reduced-motion: reduce)";
function subscribeMotion(cb: () => void) {
  const m = window.matchMedia(motionQuery);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
const useReducedMotion = () => useSyncExternalStore(subscribeMotion, () => window.matchMedia(motionQuery).matches, () => false);

/** Fades and lifts a part of the mock in once its step is reached. */
const reveal = (on: boolean) =>
  cn("motion-safe:transition-all motion-safe:duration-500", on ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0");

export function ProShowcase() {
  const { dict, t } = useI18n();
  const sc = dict.pricing.showcase;
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [active, setActive] = useState(0);
  // Complete until it plays (what the server renders, and what a still reader sees).
  const [step, setStep] = useState(DEMOS[0].steps - 1);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [manual, setManual] = useState(false);

  const demo = DEMOS[active];
  const last = demo.steps - 1;
  const running = visible && !paused && !reduced;
  const shown = reduced ? last : step;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      setVisible(e.isIntersecting);
      // The first time it comes into view, play from the start.
      if (e.isIntersecting && !started.current) {
        started.current = true;
        setStep(0);
      }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setTimeout(() => {
      if (step < last) setStep(step + 1);
      else if (manual) setStep(0);
      else {
        setActive((active + 1) % DEMOS.length);
        setStep(0);
      }
    }, step < last ? STEP_MS : HOLD_MS);
    return () => clearTimeout(id);
  }, [running, step, last, manual, active]);

  const choose = (i: number) => {
    started.current = true;
    setActive(i);
    setStep(0);
    setManual(true);
  };

  const free = t(`pricing.showcase.demos.${demo.key}.free`, { n: FREE_CHAT_DAILY_LIMIT });

  return (
    <section id="pro" className="mt-14 scroll-mt-24" aria-labelledby="pro-title">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{sc.eyebrow}</p>
      <h2 id="pro-title" className="mt-1 font-display text-2xl font-semibold text-ink">{sc.title}</h2>
      <p className="mt-1 text-sm text-ink-soft">{sc.subtitle}</p>

      <div ref={ref} className="mt-5 grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div role="tablist" aria-label={sc.title} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
          {DEMOS.map((x, i) => {
            const on = i === active;
            const Icon = x.icon;
            return (
              <button
                key={x.key}
                type="button"
                role="tab"
                id={`pro-tab-${x.key}`}
                aria-selected={on}
                aria-controls="pro-panel"
                onClick={() => choose(i)}
                className={cn(
                  "relative shrink-0 overflow-hidden rounded-lg border px-3 py-2 text-left transition-colors lg:w-full",
                  on ? "border-ink bg-ink text-paper" : "border-rule text-ink hover:border-ink",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden /> {sc.demos[x.key].name}
                </span>
                <span className={cn("mt-0.5 hidden text-xs lg:block", on ? "text-paper/75" : "text-ink-soft")}>{sc.demos[x.key].short}</span>
                {on && (
                  <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-marker motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${((shown + 1) / x.steps) * 100}%` }} />
                )}
              </button>
            );
          })}
        </div>

        <div role="tabpanel" id="pro-panel" aria-labelledby={`pro-tab-${demo.key}`} className="min-w-0 overflow-hidden rounded-xl border-2 border-ink bg-paper">
          <div className="relative h-[25rem] overflow-hidden p-4 sm:h-[22rem] sm:p-6" aria-hidden>
            {demo.key === "tutor" && <TutorDemo step={shown} />}
            {demo.key === "writing" && <WritingDemo step={shown} />}
            {demo.key === "readiness" && <ReadinessDemo step={shown} />}
            {demo.key === "live" && <LiveDemo step={shown} />}
            {demo.key === "official" && <OfficialDemo step={shown} />}
            {demo.key === "photos" && <PhotosDemo step={shown} />}
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-rule px-4 py-2.5 sm:px-6">
            <p className="min-w-0 text-xs text-ink-soft">
              <span className="font-semibold uppercase tracking-[0.12em] text-ink">{sc.freeLabel}:</span> {free}
            </p>
            {!reduced && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink-soft hover:text-ink"
                aria-label={paused ? sc.play : sc.pause}
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── The demos (mock screens, in the app's own style) ────────────────────────

function Bubble({ me, children, className }: { me?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed", me ? "ml-auto rounded-br-sm bg-ink text-paper" : "rounded-bl-sm border border-rule bg-paper text-ink", className)}>
      {children}
    </div>
  );
}

function TutorDemo({ step }: { step: number }) {
  const { dict } = useI18n();
  const d = dict.pricing.showcase.demos.tutor;
  const lesson = step >= 4;
  return (
    <div className="relative h-full">
      {/* The chat… */}
      <div className={cn("absolute inset-0 space-y-3", reveal(!lesson))}>
        <Bubble me>{d.question}</Bubble>
        <div className={cn("flex gap-1 pl-1", step === 1 ? "opacity-100" : "hidden")}>
          {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 rounded-full bg-ink-soft motion-safe:animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}
        </div>
        <Bubble className={reveal(step >= 2)}>{d.answer}</Bubble>
        <div className={cn("max-w-[85%] border-y-2 border-ink bg-paper px-3 py-2.5", reveal(step >= 3))}>
          <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-brand"><GraduationCap className="h-3.5 w-3.5" /> {d.lessonBadge}</p>
          <p className="font-display text-base font-semibold text-ink">{d.lessonTitle}</p>
          <p className="text-xs text-ink-soft">{d.lessonMeta}</p>
          <span className="mt-2 inline-block rounded-md bg-btn px-3 py-1.5 text-xs font-medium text-white">{d.lessonCta}</span>
        </div>
      </div>
      {/* …and the lesson it prepared. */}
      <div className={cn("absolute inset-0 space-y-3", reveal(lesson))}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{d.exercise}</p>
        <p className="font-display text-xl font-semibold text-ink">{d.lessonTitle}</p>
        <p className="font-serif text-lg text-ink">I was born ___ 1998.</p>
        <div className="flex gap-2">
          {["at", "on", "in"].map((o) => (
            <span key={o} className={cn("rounded-md border px-4 py-1.5 text-sm motion-safe:transition-colors", step >= 5 && o === "in" ? "border-ink bg-ink text-paper" : "border-rule text-ink")}>{o}</span>
          ))}
        </div>
        <p className={cn("flex items-center gap-1.5 text-sm font-medium text-ink", reveal(step >= 5))}><Check className="h-4 w-4" /> {d.right}</p>
      </div>
    </div>
  );
}

function WritingDemo({ step }: { step: number }) {
  const { dict } = useI18n();
  const d = dict.pricing.showcase.demos.writing;
  const mark = (on: boolean) => cn("motion-safe:transition-colors", on && "underline decoration-wavy decoration-red-500 decoration-2 underline-offset-4");
  const criteria: [string, number][] = [["Task fulfilment", 3], ["Organisation", 2.5], ["Language control", 2]];
  return (
    <div className="space-y-4">
      <p className="font-serif text-[15px] leading-8 text-ink sm:text-base">
        Many people <span className={mark(step >= 1)}>thinks</span> that social media is bad for teenagers. In my opinion, it{" "}
        <span className={cn(mark(step >= 2), step >= 2 && "bg-red-100/70 dark:bg-red-950/50")}>depends of</span> how they use it, and{" "}
        <span className={mark(step >= 3)}>a lot of informations</span> online are not true.
      </p>
      <div className={cn("border-l-2 border-pen pl-3 text-sm", reveal(step >= 2))}>
        <p><span className="text-pen line-through">depends of</span> <span className="text-ink-soft">→</span> <span className="font-medium text-ink">depends on</span> <span className="ml-1 text-xs text-ink-soft">{d.tag}</span></p>
        <p className="text-xs text-ink-soft">{d.note}</p>
      </div>
      <div className={cn("flex flex-wrap items-end justify-between gap-4", reveal(step >= 4))}>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{d.criteria}</p>
          {criteria.map(([name, v]) => (
            <div key={name} className="flex items-center gap-3 text-xs">
              <span className="w-28 shrink-0 text-ink">{name}</span>
              <span className="h-1.5 flex-1 rounded-full bg-ink/10"><span className="block h-full rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-700" style={{ width: step >= 4 ? `${(v / 4) * 100}%` : "0%" }} /></span>
              <span className="w-8 text-right tabular-nums text-ink">{v}/4</span>
            </div>
          ))}
        </div>
        <Stamp band="merit">Merit</Stamp>
      </div>
    </div>
  );
}

function ReadinessDemo({ step }: { step: number }) {
  const { dict } = useI18n();
  const d = dict.pricing.showcase.demos.readiness;
  const skills: [keyof typeof dict.readiness.skill, number][] = [["reading", 72], ["writing", 48], ["speaking", 66], ["listening", 58]];
  const pct = step === 0 ? 0 : step === 1 ? 38 : 62;
  return (
    <div className="grid h-full gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-3">
        <div>
          <p className="font-display text-ink">
            <span className="text-6xl font-semibold tabular-nums">{pct}</span><span className="text-2xl text-ink-soft">%</span>
          </p>
          <p className="text-sm text-ink-soft">{d.label}</p>
        </div>
        <span className="block h-2.5 rounded-full bg-[#cde2fb] dark:bg-[#104281]"><span className="block h-full rounded-full bg-[#2a78d6] motion-safe:transition-[width] motion-safe:duration-700 dark:bg-[#3987e5]" style={{ width: `${pct}%` }} /></span>
        <ul className="space-y-1.5 pt-1">
          {skills.map(([k, v]) => (
            <li key={k} className="flex items-center gap-3 text-xs">
              <span className="w-16 shrink-0 text-ink">{dict.readiness.skill[k]}</span>
              <span className="h-1.5 flex-1 rounded-full bg-ink/10"><span className={cn("block h-full rounded-full motion-safe:transition-[width] motion-safe:duration-700", v < 50 ? "bg-pen" : "bg-ink")} style={{ width: step >= 2 ? `${v}%` : "0%" }} /></span>
              <span className="w-6 text-right tabular-nums text-ink">{step >= 2 ? v : ""}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-3">
        <div className={cn("border-l-2 border-pen pl-3", reveal(step >= 3))}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">{d.weakest}</p>
          <p className="text-sm font-medium text-ink">{d.criterion} · 44%</p>
        </div>
        <svg viewBox="0 0 200 80" className="h-24 w-full text-ink">
          <line x1="0" y1="40" x2="200" y2="40" className="stroke-rule" strokeDasharray="4 4" />
          <polyline
            points="0,70 40,62 80,55 120,46 160,38 200,30"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray="1"
            strokeDashoffset={step >= 4 ? 0 : 1}
            className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000"
          />
        </svg>
        <p className={cn("text-sm text-ink", reveal(step >= 4))}>{d.readyBy}</p>
      </div>
    </div>
  );
}

function LiveDemo({ step }: { step: number }) {
  const { dict } = useI18n();
  const d = dict.pricing.showcase.demos.live;
  const lines: [boolean, string][] = [
    [false, "So, what topic have you brought today?"],
    [true, "Well, I've chosen urban traffic, because it affects everyone in my city."],
    [false, "Interesting. What would you change first?"],
    [true, "To be honest, I'd start with low-emission zones…"],
  ];
  const speaking = step < 4;
  return (
    <div className="flex h-full flex-col gap-4">
      <style>{"@keyframes pro-wave{0%,100%{transform:scaleY(.25)}50%{transform:scaleY(1)}}"}</style>
      <div className="flex h-14 items-center justify-center gap-1">
        {Array.from({ length: 28 }, (_, i) => (
          <span
            key={i}
            className="h-full w-1 origin-center rounded-full bg-ink"
            style={{ transform: "scaleY(.25)", animation: speaking ? `pro-wave ${700 + (i % 5) * 140}ms ease-in-out ${i * 45}ms infinite` : undefined }}
          />
        ))}
      </div>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-hidden">
        {lines.map(([me, text], i) => (
          <p key={i} className={cn("text-sm leading-relaxed", reveal(step >= i))}>
            <span className={cn("mr-2 text-[11px] font-semibold uppercase tracking-[0.12em]", me ? "text-ink" : "text-ink-soft")}>{me ? d.you : d.examiner}</span>
            <span className={me ? "text-ink" : "italic text-ink-soft"}>{text}</span>
          </p>
        ))}
      </div>
      <p className={cn("self-start rounded-[3px] bg-marker/50 px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-ink", reveal(step >= 4))}>{d.sessions}</p>
    </div>
  );
}

function OfficialDemo({ step }: { step: number }) {
  const { dict } = useI18n();
  const d = dict.pricing.showcase.demos.official;
  const answers: [string, string, boolean][] = [["1", "B", true], ["2", "false", true], ["3", "not given", false], ["4", "C", true]];
  return (
    <div className="grid h-full gap-5 sm:grid-cols-2">
      <div className="relative overflow-hidden rounded-md border border-rule bg-[#fdfbf4] p-3 dark:bg-zinc-900">
        <style>{"@keyframes pro-scan{0%{top:0}100%{top:100%}}"}</style>
        {answers.map(([n, a]) => (
          <p key={n} className="font-hand text-xl leading-9 text-ink">{n}. {a}</p>
        ))}
        <p className="font-hand text-lg leading-7 text-ink">Task 4: Nowadays many people depends of…</p>
        {step === 0 && <span className="absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-marker/50 to-transparent" style={{ animation: "pro-scan 1.4s linear infinite" }} />}
      </div>
      <div className="space-y-2">
        <p className={cn("text-xs text-ink-soft", step === 0 ? "opacity-100" : "hidden")}>{d.scanning}</p>
        <ul className={cn("divide-y divide-rule border-y border-rule text-sm", reveal(step >= 1))}>
          {answers.map(([n, a, ok]) => (
            <li key={n} className="flex items-center justify-between py-1.5">
              <span className="text-ink">{n}. {a}</span>
              <span className={cn(reveal(step >= 2), ok ? "text-ink" : "text-pen")}>{ok ? "✓" : "✗"}</span>
            </li>
          ))}
        </ul>
        <div className={cn("flex flex-wrap gap-x-4 gap-y-1 pt-1 text-sm", reveal(step >= 2))}>
          <span className="font-semibold text-ink">Reading 27/30</span>
          <span className={cn("text-ink", reveal(step >= 3))}>Task 3 · 2.5/4</span>
          <span className={cn("text-ink", reveal(step >= 3))}>Task 4 · 3/4</span>
        </div>
        <p className={cn("text-xs text-ink-soft", reveal(step >= 3))}>{d.result}</p>
      </div>
    </div>
  );
}

function PhotosDemo({ step }: { step: number }) {
  const { dict } = useI18n();
  const d = dict.pricing.showcase.demos.photos;
  const words: [string, string][] = [["come across", "encontrarse con"], ["put off", "posponer"], ["turn down", "rechazar"], ["bring up", "sacar (un tema)"], ["carry on", "seguir"]];
  return (
    <div className="grid h-full gap-5 sm:grid-cols-[11rem_minmax(0,1fr)]">
      <div className="flex gap-3 sm:flex-col">
        <div className="flex-1 rotate-[-2deg] rounded-md border border-rule bg-[#fdfbf4] p-2 shadow-sm dark:bg-zinc-900">
          <p className="font-hand text-base leading-6 text-ink">come across<br />put off · turn down<br />bring up…</p>
          <p className="mt-1 flex items-center gap-1 text-[10px] text-ink-soft"><Camera className="h-3 w-3" /> {d.photo}</p>
        </div>
        <div className="flex flex-1 rotate-[1.5deg] items-center justify-center rounded-md bg-ink p-3 text-paper shadow-sm">
          <span className="flex flex-col items-center gap-1 text-[10px]"><Video className="h-6 w-6" /> {d.video}</span>
        </div>
      </div>
      <div className="min-w-0 space-y-2">
        <ul className="divide-y divide-rule border-y border-rule text-sm">
          {words.map(([en, es], i) => (
            <li key={en} className={cn("flex items-baseline justify-between gap-3 py-1.5", reveal(step >= 1 + Math.floor(i / 2)))}>
              <span className="font-medium text-ink">{en}</span>
              <span className="truncate text-ink-soft">{es}</span>
            </li>
          ))}
        </ul>
        <p className={cn("flex items-center gap-1.5 text-sm font-semibold text-ink", reveal(step >= 4))}><Check className="h-4 w-4" /> {d.created}</p>
      </div>
    </div>
  );
}
