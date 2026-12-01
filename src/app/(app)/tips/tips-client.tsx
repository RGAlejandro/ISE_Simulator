"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n/language-provider";
import { InkLink, NotebookHeader, NotebookPage, Section, Stamp } from "@/components/notebook/notebook";
import { useTagLabel } from "@/components/teacher/teacher-parts";
import { ExamTimeline, GenreGuide, MythQuiz, OralExample, WritingExample, eyebrow } from "@/components/guide/guide-parts";
import {
  GENRES_SLUG,
  GUIDE_READ_KEY,
  GUIDE_SECTIONS,
  guideModule,
  orderSections,
  parseRead,
  rwTimeline,
  slTimeline,
  withRead,
  type GuideModule,
  type GuideSection,
} from "@/lib/exam-guide";
import type { GuidePersonal } from "@/lib/exam-guide-server";
import type { ExamFormat } from "@/lib/exam-sprint-server";
import type { ExamLevel } from "@/types";
import { cn } from "@/lib/utils";

// Sections read (their quiz answered), kept in this browser. Falls back to memory when storage is blocked.
const readListeners = new Set<() => void>();
let readMemory = "";
function readRaw(): string {
  try {
    return window.localStorage.getItem(GUIDE_READ_KEY) ?? readMemory;
  } catch {
    return readMemory;
  }
}
function subscribeRead(cb: () => void) {
  readListeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === GUIDE_READ_KEY) cb(); };
  window.addEventListener("storage", onStorage);
  return () => {
    readListeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}
function markRead(slug: string) {
  readMemory = withRead(readRaw(), slug);
  try {
    window.localStorage.setItem(GUIDE_READ_KEY, readMemory);
  } catch {
    // Private mode or blocked storage: remembered until the page is closed.
  }
  readListeners.forEach((l) => l());
}

const DEFAULT_LEVEL: ExamLevel = "ISE_II";
const chip = (active: boolean) => cn(
  "rounded-md border px-3 py-1.5 text-sm transition-colors",
  active ? "border-ink bg-ink text-paper" : "border-rule text-ink hover:border-ink",
);

interface Props {
  levels: { value: ExamLevel; label: string; format: ExamFormat }[];
  /** The signed-in learner's level, module, date and most repeated mistake. */
  personal: GuidePersonal | null;
  signedIn: boolean;
}

export function TipsClient({ levels, personal, signedIn }: Props) {
  const { dict, t, locale } = useI18n();
  const g = dict.tips;
  const tagLabel = useTagLabel();
  const goal = guideModule(personal?.modules);
  const [level, setLevel] = useState<ExamLevel>(personal?.level ?? DEFAULT_LEVEL);
  const [filter, setFilter] = useState<"all" | GuideModule>("all");
  const raw = useSyncExternalStore(subscribeRead, readRaw, () => "");
  const read = useMemo(() => parseRead(raw), [raw]);

  const current = levels.find((l) => l.value === level) ?? levels[0];
  const format = current.format;
  const sections = orderSections(goal, filter);
  const showRW = filter !== "SL";
  const showSL = filter !== "RW";
  const timelines = [
    { module: "RW" as const, show: showRW, title: g.timeline.rw, steps: rwTimeline(format.rwMinutes) },
    { module: "SL" as const, show: showSL, title: g.timeline.sl, steps: slTimeline(format.oral) },
  ]
    .filter((x) => x.show)
    .sort((a, b) => (a.module === goal ? -1 : b.module === goal ? 1 : 0));
  const count = (m: GuideModule) => GUIDE_SECTIONS.filter((s) => s.module === m).length;
  const moduleLabel = (s: GuideSection) => (s.module ? g.filter[s.module] : "Trinity ISE");

  const examDay = personal?.examDate
    ? personal.daysLeft === 0 ? g.personal.today
      : personal.daysLeft === 1 ? g.personal.tomorrow
      : t("tips.personal.days", { n: personal.daysLeft ?? 0 })
    : null;
  const myLevel = personal?.level ? levels.find((l) => l.value === personal.level)?.label : null;

  // Section numbers in the margin: the timeline is 1, then the sections (and the genres after Task 4).
  let n = 1;

  return (
    <div className="flex-1 bg-paper">
      <NotebookPage className="pb-16">
        <NotebookHeader
          eyebrow={g.eyebrow}
          title={<>{g.title} <span className="marker-underline italic">{g.titleAccent}</span></>}
          subtitle={g.subtitle}
        />

        {personal ? (
          <div className="mb-8 grid gap-6 border-y border-rule py-4 md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
            <div>
              <p className={eyebrow}>{g.personal.exam}</p>
              <p className="mt-1 font-display text-lg font-semibold text-ink">{[myLevel, dict.goal.modules[personal.modules]].filter(Boolean).join(" · ")}</p>
              {examDay && (
                <p className="text-sm text-ink-soft first-letter:uppercase">
                  {new Date(`${personal.examDate}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long" })} · {examDay}
                </p>
              )}
            </div>
            {personal.mistake && (
              <div className="min-w-0">
                <p className={eyebrow}>{g.personal.mistakeTitle}</p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
                  <span className="font-display text-lg font-semibold text-ink">{tagLabel(personal.mistake.tag)}</span>
                  <span className="text-xs font-semibold tabular-nums text-pen">{t("tips.personal.mistakeCount", { n: personal.mistake.count })}</span>
                </p>
                {personal.mistake.quote && (
                  <p className="text-sm">
                    <span className="text-pen line-through decoration-pen/70">{personal.mistake.quote}</span>
                    <span className="text-ink-soft"> → </span>
                    <span className="font-medium text-ink">{personal.mistake.correction}</span>
                  </p>
                )}
                {personal.mistake.explanation && <p className="text-xs leading-relaxed text-ink-soft">{personal.mistake.explanation}</p>}
                <InkLink href="/quiz" className="mt-2">{g.personal.practise}</InkLink>
              </div>
            )}
          </div>
        ) : !signedIn ? (
          <p className="mb-8 max-w-2xl border-l-2 border-marker pl-3 text-sm text-ink-soft">
            {g.personal.signIn}{" "}
            <Link href={`/sign-in?redirect_url=${encodeURIComponent("/tips")}`} className="font-medium text-ink underline decoration-marker decoration-4 underline-offset-2">
              {g.personal.signInCta}
            </Link>
          </p>
        ) : null}

        {/* Level (timeline, word counts, genres) and which module to show. */}
        <div className="mb-8 flex flex-wrap items-end gap-x-8 gap-y-4">
          <div className="space-y-1.5">
            <p className={eyebrow}>{g.level}</p>
            <div className="flex flex-wrap gap-1.5">
              {levels.map((l) => (
                <button key={l.value} type="button" aria-pressed={level === l.value} onClick={() => setLevel(l.value)} className={chip(level === l.value)}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className={eyebrow}>{g.filter.label}</p>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")} className={chip(filter === "all")}>{g.filter.all}</button>
              {(["RW", "SL"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={filter === m} onClick={() => setFilter(m)} className={chip(filter === m)}>
                  {g.filter[m]} · {count(m)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <nav aria-label={g.contents} className="mb-10">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
            <p className={eyebrow}>{g.contents}</p>
            <p className="text-xs tabular-nums text-ink-soft">{t("tips.read", { n: read.length, total: GUIDE_SECTIONS.length })}</p>
          </div>
          <ol className="grid gap-x-8 sm:grid-cols-2">
            {sections.map((s) => {
              const done = read.includes(s.slug);
              return (
                <li key={s.slug}>
                  <a href={`#${s.slug}`} className="group flex items-center gap-2 border-b border-dotted border-rule py-1.5 text-sm text-ink">
                    <span aria-hidden className={cn("grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border", done ? "border-ink bg-ink text-paper" : "border-ink-soft/50")}>
                      {done && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="group-hover:underline decoration-marker decoration-2 underline-offset-4">{g.section[s.key].title}</span>
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>

        <Section n={n++} title={g.timeline.title}>
          <p className="-mt-2 mb-6 max-w-2xl text-sm leading-relaxed text-ink-soft">{t("tips.timeline.subtitle", { n: format.rwMinutes })}</p>
          <div className={cn("grid gap-12", timelines.length > 1 && "md:grid-cols-2")}>
            {timelines.map((tl) => (
              <ExamTimeline
                key={tl.module}
                title={tl.title}
                steps={tl.steps}
                mine={tl.module === goal}
                words={tl.module === "RW" ? { task3: format.task3Words, task4: format.task4Words } : undefined}
              />
            ))}
          </div>
          {showRW && <p className="mt-6 max-w-2xl text-xs leading-relaxed text-ink-soft">{g.timeline.note}</p>}
        </Section>

        {sections.map((s) => {
          const sd = g.section[s.key];
          const done = read.includes(s.slug);
          const section = (
            <Section
              key={s.slug}
              id={s.slug}
              n={n++}
              className="scroll-mt-20"
              eyebrow={<>{moduleLabel(s)}{s.module && s.module === goal && <> · {g.personal.goal}</>}</>}
              title={sd.title}
              action={done ? <Stamp band="pass">{g.readStamp}</Stamp> : undefined}
            >
              <p className="-mt-2 mb-6 max-w-2xl text-[15px] leading-relaxed text-ink-soft">{sd.intro}</p>
              <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
                <ol className="divide-y divide-rule border-y border-rule">
                  {sd.tips.map((tip, i) => (
                    <li key={i} className="flex gap-4 py-3">
                      <span aria-hidden className="w-5 shrink-0 font-display text-lg font-semibold leading-6 text-ink-soft/70 tabular-nums">{i + 1}</span>
                      <p className="text-[15px] leading-6 text-ink">{tip}</p>
                    </li>
                  ))}
                </ol>
                <div className="space-y-6">
                  <div className="border-l-2 border-pen pl-3">
                    <p className={cn(eyebrow, "text-pen")}>{g.callout.mistake}</p>
                    <p className="mt-1 text-sm leading-relaxed text-ink">{sd.mistake}</p>
                  </div>
                  <div className="border-l-2 border-marker pl-3">
                    <p className={eyebrow}>{g.callout.proTip}</p>
                    <p className="mt-1 font-hand text-lg leading-snug text-ink">{sd.proTip}</p>
                  </div>
                </div>
              </div>

              {(s.key === "readingIntoWriting" || s.key === "extendedWriting") && <WritingExample exampleKey={s.key} />}
              {(s.key === "oralTopic" || s.key === "oralConversation") && <OralExample exampleKey={s.key} />}
              {s.key === "oralConversation" && format.subjectAreas.length > 0 && (
                <div className="mt-6 space-y-2">
                  <p className="text-xs text-ink-soft">{g.genres.areas}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {format.subjectAreas.map((a) => (
                      <span key={a} className="rounded-full border border-rule px-2.5 py-0.5 text-xs text-ink">{a}</span>
                    ))}
                  </div>
                </div>
              )}

              <MythQuiz key={`${s.key}-${locale}`} sectionKey={s.key} onDone={() => markRead(s.slug)} />
              <InkLink href={s.href} className="mt-6">{sd.cta}</InkLink>
            </Section>
          );
          if (s.key !== "extendedWriting") return section;
          return [
            section,
            <Section key={GENRES_SLUG} id={GENRES_SLUG} n={n++} className="scroll-mt-20" eyebrow={g.filter.RW} title={g.genres.title}>
              <p className="-mt-2 mb-5 max-w-2xl text-sm leading-relaxed text-ink-soft">{t("tips.genres.subtitle", { level: current.label })}</p>
              <GenreGuide genres={format.genres} />
            </Section>,
          ];
        })}

        <section className="mt-2 flex flex-col gap-5 border-y-2 border-ink py-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl space-y-1">
            <h2 className="font-display text-2xl font-semibold text-ink">{g.bottom.title}</h2>
            <p className="text-sm leading-relaxed text-ink-soft">{g.bottom.body}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
            <Button asChild className="gap-1.5">
              <Link href="/practice?start=written">{g.bottom.fullExam} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/practice">{g.bottom.targeted}</Link>
            </Button>
          </div>
        </section>
      </NotebookPage>
    </div>
  );
}
