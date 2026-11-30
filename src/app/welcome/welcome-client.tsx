"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useI18n } from "@/components/i18n/language-provider";
import { EXAM_LEVELS } from "@/lib/constants";
import { MODULE_SKILLS, type ExamModulesValue, type Skill, type TargetBandValue } from "@/lib/readiness";
import { diagnosticHref, firstStep, startingOrder, type SelfAssessment, type SelfRating } from "@/lib/welcome";
import { cn } from "@/lib/utils";
import type { ExamLevel } from "@/types";

interface Initial {
  examLevel: ExamLevel | null;
  examDate: string | null;
  examModules: ExamModulesValue;
  targetBand: TargetBandValue;
  selfAssessment: SelfAssessment;
}

type Step = 1 | 2 | 3;

const MODULE_OPTIONS: ExamModulesValue[] = ["BOTH", "READING_WRITING", "SPEAKING_LISTENING"];
const TARGET_OPTIONS: TargetBandValue[] = ["PASS", "MERIT", "DISTINCTION"];
const RATINGS: { value: SelfRating; key: "hard" | "ok" | "good" }[] = [
  { value: 1, key: "hard" },
  { value: 2, key: "ok" },
  { value: 3, key: "good" },
];

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const chip = (active: boolean) => cn(
  "rounded-md border px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marker",
  active ? "border-ink bg-ink text-paper" : "border-rule text-ink hover:border-ink",
);
const labelCls = "text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-soft";

/**
 * First-run welcome in three steps: the exam (level, modules, band, date),
 * a quick self-assessment per skill, and the first marked exercise to do.
 * Everything is saved in one request when the learner leaves step 2.
 */
export function WelcomeClient({ firstName, initial }: { firstName: string | null; initial: Initial }) {
  const { dict, t, locale } = useI18n();
  const w = dict.welcome;
  const [step, setStep] = useState<Step>(1);

  const [level, setLevel] = useState<ExamLevel | null>(initial.examLevel);
  const [modules, setModules] = useState<ExamModulesValue>(initial.examModules);
  const [target, setTarget] = useState<TargetBandValue>(initial.targetBand);
  const [date, setDate] = useState(initial.examDate ?? "");
  // Someone reopening the welcome who saved a level but no date already said "no date yet".
  const [noDate, setNoDate] = useState(!initial.examDate && initial.examLevel !== null);
  const [ratings, setRatings] = useState<SelfAssessment>(initial.selfAssessment);
  const [saved, setSaved] = useState<SelfAssessment | null>(null);

  const [saving, setSaving] = useState<"next" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const goalSkills = MODULE_SKILLS[modules];
  const examReady = level !== null && (noDate || date !== "");

  const save = async (self: SelfAssessment, how: "next" | "skip") => {
    if (!level || saving) return;
    setSaving(how);
    setError(null);
    try {
      const res = await fetch("/api/user/exam-goal", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          examLevel: level,
          examDate: noDate ? null : date,
          examModules: modules,
          targetBand: target,
          selfAssessment: self,
          completeWelcome: true,
        }),
      });
      if (!res.ok) throw new Error();
      setSaved(self);
      setStep(3);
      window.scrollTo({ top: 0 });
    } catch {
      setError(w.saveError);
    } finally {
      setSaving(null);
    }
  };

  // Only the skills of the goal count: a rating for a module they already passed is dropped.
  const goalRatings = (): SelfAssessment =>
    Object.fromEntries(goalSkills.filter((s) => ratings[s]).map((s) => [s, ratings[s]])) as SelfAssessment;

  const levelLabel = (value: ExamLevel | null) => {
    const l = EXAM_LEVELS.find((x) => x.value === value);
    return l ? `${l.label} (${l.cefr})` : "";
  };

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 pt-6 sm:px-6">
        <span className="inline-flex items-center gap-2 font-display text-lg font-semibold">
          <BookOpen className="h-5 w-5" aria-hidden />
          ISE Simulator
        </span>
        <div className="flex items-center gap-1">
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-8 sm:px-6">
        <Progress step={step} />

        {step === 1 && (
          <section aria-labelledby="welcome-exam" className="space-y-8">
            <div className="space-y-2">
              <p className={labelCls}>{firstName ? t("welcome.hello", { name: firstName }) : w.helloAnon}</p>
              <h1 id="welcome-exam" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{w.exam.title}</h1>
              <p className="max-w-xl text-base leading-relaxed text-ink-soft">{w.exam.subtitle}</p>
            </div>

            <fieldset className="space-y-2">
              <legend className={labelCls}>{dict.dashboard.plan.levelLabel}</legend>
              <div className="flex flex-wrap gap-2">
                {EXAM_LEVELS.map((l) => (
                  <button key={l.value} type="button" aria-pressed={level === l.value} onClick={() => setLevel(l.value)} className={chip(level === l.value)}>
                    {l.label} <span className={level === l.value ? "text-paper/70" : "text-ink-soft"}>· {l.cefr}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className={labelCls}>{dict.goal.modulesLabel}</legend>
              <div className="flex flex-wrap gap-2">
                {MODULE_OPTIONS.map((m) => (
                  <button key={m} type="button" aria-pressed={modules === m} onClick={() => setModules(m)} className={chip(modules === m)}>
                    {dict.goal.modules[m]}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className={labelCls}>{dict.goal.targetLabel}</legend>
              <div className="flex flex-wrap gap-2">
                {TARGET_OPTIONS.map((tb) => (
                  <button key={tb} type="button" aria-pressed={target === tb} onClick={() => setTarget(tb)} className={chip(target === tb)}>
                    {dict.goal.targets[tb]}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className={labelCls}>{dict.dashboard.plan.dateLabel}</legend>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <input
                  type="date"
                  aria-label={dict.dashboard.plan.dateLabel}
                  value={date}
                  min={todayIso()}
                  disabled={noDate}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 rounded-md border border-rule bg-transparent px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-marker disabled:opacity-40"
                />
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={noDate}
                    onChange={(e) => setNoDate(e.target.checked)}
                    className="h-4 w-4 accent-[var(--ink)]"
                  />
                  {w.exam.noDate}
                </label>
              </div>
              {level !== null && !examReady && <p className="text-xs text-ink-soft">{w.exam.dateHint}</p>}
            </fieldset>

            <div className="border-t border-rule pt-6">
              <Button onClick={() => setStep(2)} disabled={!examReady} className="h-11 gap-2 px-5">
                {w.exam.continue} <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section aria-labelledby="welcome-self" className="space-y-8">
            <div className="space-y-2">
              <h1 id="welcome-self" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{w.self.title}</h1>
              <p className="max-w-xl text-base leading-relaxed text-ink-soft">{w.self.subtitle}</p>
            </div>

            <ul className="divide-y divide-rule border-y border-rule">
              {goalSkills.map((skill) => (
                <li key={skill} className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="font-display text-xl font-semibold">{dict.readiness.skill[skill]}</p>
                    <p className="text-sm text-ink-soft">{w.self.hint[skill]}</p>
                  </div>
                  <div role="radiogroup" aria-label={dict.readiness.skill[skill]} className="flex shrink-0 gap-2">
                    {RATINGS.map(({ value, key }) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={ratings[skill] === value}
                        onClick={() => setRatings((r) => ({ ...r, [skill]: value }))}
                        className={chip(ratings[skill] === value)}
                      >
                        {w.self.rating[key]}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>

            {error && <p role="alert" className="text-sm text-pen">{error}</p>}

            <div className="flex flex-wrap items-center gap-3">
              <Button variant="ghost" onClick={() => setStep(1)} disabled={saving !== null} className="gap-2">
                <ArrowLeft className="h-4 w-4" /> {w.self.back}
              </Button>
              <div className="ml-auto flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={() => save({}, "skip")} disabled={saving !== null} className="gap-2">
                  {saving === "skip" && <Loader2 className="h-4 w-4 animate-spin" />} {w.self.skip}
                </Button>
                <Button onClick={() => save(goalRatings(), "next")} disabled={saving !== null} className="h-11 gap-2 px-5">
                  {saving === "next" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {w.self.next} {saving !== "next" && <ArrowRight className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </section>
        )}

        {step === 3 && level && (
          <StartStep
            firstName={firstName}
            level={level}
            levelText={levelLabel(level)}
            modules={modules}
            target={target}
            date={noDate ? null : date}
            self={saved}
            locale={locale}
            onEdit={() => setStep(1)}
          />
        )}
      </main>
    </div>
  );
}

/** "Paso 2 de 3" with the three step names. */
function Progress({ step }: { step: Step }) {
  const { dict, t } = useI18n();
  const names = [dict.welcome.steps.exam, dict.welcome.steps.self, dict.welcome.steps.start];
  return (
    <div className="mb-10 space-y-3">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">{t("welcome.stepOf", { n: step })}</p>
      <ol className="grid grid-cols-3 gap-2">
        {names.map((name, i) => {
          const n = i + 1;
          return (
            <li key={name} aria-current={n === step ? "step" : undefined} className="space-y-1.5">
              <div className={cn("h-1 rounded-full", n <= step ? "bg-ink" : "bg-rule")} />
              <p className={cn("flex items-center gap-1 text-xs", n === step ? "font-semibold text-ink" : "text-ink-soft")}>
                {n < step && <Check className="h-3 w-3" aria-hidden />}
                {name}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Step 3: the goal as saved and the first marked exercise to do. */
function StartStep({ firstName, level, levelText, modules, target, date, self, locale, onEdit }: {
  firstName: string | null;
  level: ExamLevel;
  levelText: string;
  modules: ExamModulesValue;
  target: TargetBandValue;
  date: string | null;
  self: SelfAssessment | null;
  locale: string;
  onEdit: () => void;
}) {
  const { dict, t } = useI18n();
  const s = dict.welcome.start;
  const first = firstStep(modules, level, self);
  const then: Skill[] = startingOrder(modules, self).slice(1);
  const skillName = (k: Skill) => dict.readiness.skill[k];
  const goalVars = { level: levelText, modules: dict.goal.modules[modules], target: dict.goal.targets[target] };
  const when = date
    ? new Date(`${date}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <section aria-labelledby="welcome-start" className="space-y-8">
      <div className="space-y-2">
        <h1 id="welcome-start" className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
          {firstName ? t("welcome.start.ready", { name: firstName }) : s.readyAnon}
        </h1>
        <p className="text-base text-ink-soft">
          {when ? t("goal.headline", { ...goalVars, date: when }) : t("goal.headlineNoDate", goalVars)}
          {!when && <span className="block text-sm">{s.noDate}</span>}
        </p>
      </div>

      <div className="space-y-4 border-y border-rule py-6">
        <p className={labelCls}>{s.first}</p>
        <p className="font-display text-4xl font-semibold tracking-tight">{skillName(first.skill)}</p>
        <p className="text-sm text-ink-soft">{first.selfRated ? s.reasonSelf : s.reasonDefault} {s.what}</p>
        <Button asChild className="h-11 gap-2 px-5">
          <Link href={first.href}>
            {t("welcome.start.cta", { skill: skillName(first.skill) })} <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>

      {then.length > 0 && (
        <div className="space-y-2">
          <p className={labelCls}>{s.then}</p>
          <ul className="flex flex-wrap gap-2">
            {then.map((k) => (
              <li key={k}>
                <Link href={diagnosticHref(k, level)} className="inline-flex items-center gap-1.5 rounded-md border border-rule px-3 py-1.5 text-sm hover:border-ink">
                  {skillName(k)} <ArrowRight className="h-3.5 w-3.5 text-ink-soft" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-sm text-ink-soft">{s.note}</p>

      <div className="flex flex-wrap items-center gap-3 border-t border-rule pt-6">
        <Button asChild variant="outline">
          <Link href="/dashboard">{s.dashboard}</Link>
        </Button>
        <Button variant="ghost" onClick={onEdit}>{s.edit}</Button>
      </div>
    </section>
  );
}
