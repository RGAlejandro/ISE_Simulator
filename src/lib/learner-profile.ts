import { TARGET_SCORE, type Band, type CriterionObservation, type ExamModulesValue, type ReadinessReport, type Skill, type TargetBandValue } from "@/lib/readiness";
import { ISSUE_CATEGORIES, WRITING_ERROR_TAGS, type WritingErrorTag } from "@/lib/writing";
import type { ExamLevel, WritingEvaluation, WritingIssueCategory } from "@/types";

/**
 * Learner diagnosis, the deterministic part (no AI): the learner's marked work
 * turned into error trends, criterion trends, strengths and weaknesses. The AI
 * report (prompts/learner-report.ts) only narrates and prioritises these facts.
 */

/** Latest first drafts compared against the earlier ones to tell a trend. */
export const RECENT_TEXTS = 3;
/** Share of a criterion's maximum: ≈ Merit on both Trinity scales, and the Pass line. */
export const STRONG_CRITERION = 63;
export const WEAK_CRITERION = 50;
/** Change in a criterion (points of 100) worth calling out. */
export const CRITERION_SHIFT = 10;
/** Relative change in errors per 100 words worth calling out. */
export const RATE_SHIFT = 0.25;
export const MAX_POINTS = 6;
/** Marked attempts needed before the AI report is written. */
export const MIN_REPORT_EVIDENCE = 2;
export const MAX_REPORTS_PER_DAY = 3;

// ─── Writing errors ──────────────────────────────────────────────────────────

export interface ProfileDraft {
  createdAt: Date;
  wordCount: number;
  feedback: WritingEvaluation;
}

/** fixed: gone from the latest texts · new: only in the latest · single: not enough history to tell. */
export type TagStatus = "fixed" | "improving" | "persistent" | "worse" | "new" | "single";

export interface TagTrend {
  tag: WritingErrorTag;
  category: WritingIssueCategory | null;
  count: number;
  /** Texts where it appears. */
  texts: number;
  /** Errors per 100 words in the earlier texts and in the latest ones (null without both). */
  rateBefore: number | null;
  rateRecent: number | null;
  status: TagStatus;
  lastSeen: string;
  /** Newest first. */
  examples: { quote: string; correction: string; explanation: string }[];
}

export interface ErrorOverview {
  texts: number;
  words: number;
  errors: number;
  rateBefore: number | null;
  rateRecent: number | null;
  /** Largest first. */
  categories: { category: WritingIssueCategory; count: number; share: number }[];
  /** Most frequent first. */
  tags: TagTrend[];
}

const TAGS = new Set<string>(WRITING_ERROR_TAGS);
const CATEGORIES = new Set<string>(ISSUE_CATEGORIES);
const asTag = (v: unknown): WritingErrorTag => (typeof v === "string" && TAGS.has(v) ? (v as WritingErrorTag) : "other");
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Newest-first items split into the latest few and the earlier ones. */
export function splitRecent<T>(newestFirst: T[]): { recent: T[]; before: T[] } {
  if (newestFirst.length < 2) return { recent: newestFirst, before: [] };
  const k = Math.min(RECENT_TEXTS, Math.ceil(newestFirst.length / 2));
  return { recent: newestFirst.slice(0, k), before: newestFirst.slice(k) };
}

function countErrors(drafts: ProfileDraft[], tag?: WritingErrorTag): number {
  return drafts.reduce((n, d) => n + d.feedback.issues.filter((i) => !tag || asTag(i.tag) === tag).length, 0);
}

/** Errors per 100 words over `drafts`, optionally of one tag. */
function rate(drafts: ProfileDraft[], tag?: WritingErrorTag): number {
  const words = drafts.reduce((n, d) => n + Math.max(0, d.wordCount), 0);
  return words === 0 ? 0 : round2((countErrors(drafts, tag) / words) * 100);
}

export function tagStatus(o: { before: number; recent: number; rateBefore: number; rateRecent: number; recentTexts: number; hasBefore: boolean }): TagStatus {
  if (!o.hasBefore) return "single";
  if (o.before === 0) return "new";
  // One clean text isn't enough to call a mistake gone.
  if (o.recent === 0) return o.recentTexts >= 2 ? "fixed" : "improving";
  const change = o.rateBefore > 0 ? (o.rateRecent - o.rateBefore) / o.rateBefore : 0;
  if (change <= -RATE_SHIFT) return "improving";
  if (change >= RATE_SHIFT) return "worse";
  return "persistent";
}

/** Every tagged error in the learner's first drafts, by tag, with its trend. */
export function errorOverview(drafts: ProfileDraft[], maxExamples = 2): ErrorOverview {
  const sorted = drafts
    .filter((d) => Array.isArray(d.feedback?.issues))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const { recent, before } = splitRecent(sorted);
  const hasBefore = before.length > 0;

  type Acc = { count: number; texts: number; categories: Map<WritingIssueCategory, number>; lastSeen: Date; examples: TagTrend["examples"] };
  const byTag = new Map<WritingErrorTag, Acc>();
  const categories = new Map<WritingIssueCategory, number>();
  for (const d of sorted) {
    const seen = new Set<WritingErrorTag>();
    for (const issue of d.feedback.issues) {
      const tag = asTag(issue.tag);
      const acc: Acc = byTag.get(tag) ?? { count: 0, texts: 0, categories: new Map(), lastSeen: d.createdAt, examples: [] };
      acc.count++;
      if (!seen.has(tag)) {
        seen.add(tag);
        acc.texts++;
      }
      if (CATEGORIES.has(issue.category)) {
        acc.categories.set(issue.category, (acc.categories.get(issue.category) ?? 0) + 1);
        categories.set(issue.category, (categories.get(issue.category) ?? 0) + 1);
      }
      if (acc.examples.length < maxExamples && issue.quote && issue.correction) {
        acc.examples.push({ quote: issue.quote, correction: issue.correction, explanation: issue.explanation ?? "" });
      }
      byTag.set(tag, acc);
    }
  }

  const tags: TagTrend[] = [...byTag.entries()]
    .map(([tag, acc]) => {
      const rateBefore = hasBefore ? rate(before, tag) : null;
      const rateRecent = hasBefore ? rate(recent, tag) : null;
      const dominant = [...acc.categories.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      return {
        tag,
        category: dominant,
        count: acc.count,
        texts: acc.texts,
        rateBefore,
        rateRecent,
        status: tagStatus({
          before: countErrors(before, tag),
          recent: countErrors(recent, tag),
          rateBefore: rateBefore ?? 0,
          rateRecent: rateRecent ?? 0,
          recentTexts: recent.length,
          hasBefore,
        }),
        lastSeen: acc.lastSeen.toISOString(),
        examples: acc.examples,
      };
    })
    .sort((a, b) => b.count - a.count || b.texts - a.texts);

  const errors = countErrors(sorted);
  return {
    texts: sorted.length,
    words: sorted.reduce((n, d) => n + Math.max(0, d.wordCount), 0),
    errors,
    rateBefore: hasBefore ? rate(before) : null,
    rateRecent: hasBefore ? rate(recent) : null,
    categories: [...categories.entries()]
      .map(([category, count]) => ({ category, count, share: errors ? round2(count / errors) : 0 }))
      .sort((a, b) => b.count - a.count),
    tags,
  };
}

/** Errors of one tag in the drafts written after `since` (did the lesson help?). */
export function errorsAfter(drafts: ProfileDraft[], tag: string, since: Date): { errors: number; texts: number } {
  const after = drafts.filter((d) => d.createdAt > since && Array.isArray(d.feedback?.issues));
  return { errors: after.reduce((n, d) => n + d.feedback.issues.filter((i) => i.tag === tag).length, 0), texts: after.length };
}

// ─── Trinity criteria ────────────────────────────────────────────────────────

export interface CriterionTrend {
  skill: Skill;
  key: string;
  /** Recency-weighted level, % of the criterion maximum (50 ≈ Pass). */
  value: number;
  count: number;
  /** Later observations minus the earlier ones, in points (null with fewer than 2). */
  delta: number | null;
  /** % of the maximum, oldest first. */
  series: number[];
}

/** The readiness criteria (weakest first) with their history. */
export function criterionTrends(observations: CriterionObservation[], current: ReadinessReport["criteria"], maxPoints = 12): CriterionTrend[] {
  const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  return current.map((c) => {
    const series = observations
      .filter((o) => o.skill === c.skill && o.key === c.key)
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .map((o) => Math.round(o.value * 100));
    const half = Math.floor(series.length / 2);
    return {
      skill: c.skill,
      key: c.key,
      value: Math.round(c.value * 100),
      count: c.count,
      delta: series.length >= 2 ? Math.round(mean(series.slice(half)) - mean(series.slice(0, half))) : null,
      series: series.slice(-maxPoints),
    };
  });
}

// ─── Strengths and weaknesses ────────────────────────────────────────────────

export type PointKind =
  | "skillStrong" | "criterionStrong" | "criterionUp" | "accuracyUp" | "tagFixed" | "tagImproving"
  | "skillBelow" | "criterionWeak" | "tagPersistent" | "tagNew" | "criterionDown" | "accuracyDown" | "skillUnmeasured";

/** One finding, rendered by the page from its kind (text lives in the dictionaries). */
export interface ProfilePoint {
  kind: PointKind;
  skill?: Skill;
  key?: string;
  tag?: WritingErrorTag;
  /** Band-scale score (skills) or % of the criterion maximum. */
  value?: number;
  /** Points (criteria) or % change in errors per 100 words. */
  delta?: number;
  count?: number;
  texts?: number;
  band?: Band;
}

const STRENGTH_ORDER: PointKind[] = ["skillStrong", "criterionStrong", "accuracyUp", "tagFixed", "criterionUp", "tagImproving"];
const WEAKNESS_ORDER: PointKind[] = ["skillBelow", "criterionWeak", "tagPersistent", "tagNew", "criterionDown", "accuracyDown", "skillUnmeasured"];
const byOrder = (order: PointKind[]) => (a: ProfilePoint, b: ProfilePoint) => order.indexOf(a.kind) - order.indexOf(b.kind);

export function profilePoints(input: { report: ReadinessReport | null; criteria: CriterionTrend[]; errors: ErrorOverview }): { strengths: ProfilePoint[]; weaknesses: ProfilePoint[] } {
  const { report, criteria, errors } = input;
  const strengths: ProfilePoint[] = [];
  const weaknesses: ProfilePoint[] = [];

  if (report) {
    const target = TARGET_SCORE[report.focus.target];
    for (const s of [...report.skills].sort((a, b) => b.mean - a.mean)) {
      const value = Math.round(s.mean);
      if (s.count === 0) weaknesses.push({ kind: "skillUnmeasured", skill: s.skill });
      else if (s.mean >= target && s.pPass >= 0.6) strengths.push({ kind: "skillStrong", skill: s.skill, value, band: s.band });
      else if (s.mean < target) weaknesses.push({ kind: "skillBelow", skill: s.skill, value, band: s.band });
    }
  }

  for (const c of [...criteria].sort((a, b) => b.value - a.value)) {
    if (c.value >= STRONG_CRITERION && c.count >= 2) strengths.push({ kind: "criterionStrong", skill: c.skill, key: c.key, value: c.value });
    else if (c.delta !== null && c.delta >= CRITERION_SHIFT) strengths.push({ kind: "criterionUp", skill: c.skill, key: c.key, delta: c.delta, value: c.value });
  }
  for (const c of criteria) {
    if (c.value < WEAK_CRITERION) weaknesses.push({ kind: "criterionWeak", skill: c.skill, key: c.key, value: c.value, count: c.count });
    else if (c.delta !== null && c.delta <= -CRITERION_SHIFT) weaknesses.push({ kind: "criterionDown", skill: c.skill, key: c.key, delta: c.delta, value: c.value });
  }

  if (errors.rateBefore !== null && errors.rateRecent !== null && errors.rateBefore > 0) {
    const change = (errors.rateRecent - errors.rateBefore) / errors.rateBefore;
    if (change <= -RATE_SHIFT) strengths.push({ kind: "accuracyUp", delta: Math.round(-change * 100) });
    else if (change >= RATE_SHIFT) weaknesses.push({ kind: "accuracyDown", delta: Math.round(change * 100) });
  }

  for (const t of errors.tags) {
    // "other" isn't teachable, and one slip either way isn't a pattern.
    if (t.tag === "other" || t.count < 2) continue;
    if (t.status === "fixed") strengths.push({ kind: "tagFixed", tag: t.tag, count: t.count });
    else if (t.status === "improving" && t.rateBefore) {
      strengths.push({ kind: "tagImproving", tag: t.tag, delta: Math.round((1 - (t.rateRecent ?? 0) / t.rateBefore) * 100) });
    } else if (t.status === "new") weaknesses.push({ kind: "tagNew", tag: t.tag, count: t.count });
    else if (t.status !== "improving" && t.count >= 3) weaknesses.push({ kind: "tagPersistent", tag: t.tag, count: t.count, texts: t.texts });
  }

  return {
    strengths: strengths.sort(byOrder(STRENGTH_ORDER)).slice(0, MAX_POINTS),
    weaknesses: weaknesses.sort(byOrder(WEAKNESS_ORDER)).slice(0, MAX_POINTS),
  };
}

// ─── The whole profile ───────────────────────────────────────────────────────

export interface LessonEffect {
  tag: string;
  date: string;
  score: number;
  total: number;
  /** Errors of that tag in the texts written after the lesson. */
  errorsSince: number;
  textsSince: number;
}

export interface LearnerProfile {
  level: ExamLevel | null;
  cefr: string | null;
  goal: { examDate: string | null; daysLeft: number | null; modules: ExamModulesValue; target: TargetBandValue };
  /** Marked attempts at the level, every skill (what the report is written from). */
  evidence: number;
  evidenceBySkill: Record<Skill, number>;
  readiness: ReadinessReport | null;
  errors: ErrorOverview;
  criteria: CriterionTrend[];
  strengths: ProfilePoint[];
  weaknesses: ProfilePoint[];
  lessons: LessonEffect[];
  /** What the AI markers wrote, latest first (fed to the report, not shown). */
  examiner: { writingStrengths: string[]; writingNextSteps: string[]; oralSuggestions: string[] };
  vocabulary: { saved: number; learned: number; struggling: string[] };
}

// ─── AI report ───────────────────────────────────────────────────────────────

/** Where a report item can send the learner. The model picks a key, never a URL. */
export const REPORT_LINKS = ["writing", "speaking", "listening", "reading", "mock", "teacher", "quiz", "vocabulary", "translation"] as const;
export type ReportLink = (typeof REPORT_LINKS)[number];

export const REPORT_HREF: Record<ReportLink, string> = {
  writing: "/writing",
  speaking: "/exam/oral/setup?mode=live",
  listening: "/practice?start=listening",
  reading: "/practice?start=reading",
  mock: "/practice?start=written",
  teacher: "/grammar",
  quiz: "/quiz",
  vocabulary: "/vocabulary/review",
  translation: "/translation",
};

export interface LearnerReport {
  headline: string;
  summary: string;
  strengths: { title: string; evidence: string }[];
  priorities: { title: string; why: string; action: string; link: ReportLink | null }[];
  plan: { day: number; task: string; minutes: number; link: ReportLink | null }[];
  examTip: string;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const items = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}));
const reportLink = (v: unknown): ReportLink | null => (typeof v === "string" && (REPORT_LINKS as readonly string[]).includes(v) ? (v as ReportLink) : null);
const minutes = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(60, Math.max(5, Math.round(v))) : 20);

/** Validate the model's report (or a stored one). Returns null if it's unusable. */
export function sanitizeReport(raw: unknown): LearnerReport | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const headline = text(o.headline, 200);
  const summary = text(o.summary, 900);
  const strengths = items(o.strengths)
    .map((s) => ({ title: text(s.title, 90), evidence: text(s.evidence, 280) }))
    .filter((s) => s.title)
    .slice(0, 4);
  const priorities = items(o.priorities)
    .map((p) => ({ title: text(p.title, 90), why: text(p.why, 320), action: text(p.action, 280), link: reportLink(p.link) }))
    .filter((p) => p.title && p.action)
    .slice(0, 3);
  const plan = items(o.plan)
    .map((p) => ({ task: text(p.task, 200), minutes: minutes(p.minutes), link: reportLink(p.link) }))
    .filter((p) => p.task)
    .slice(0, 7)
    .map((p, i) => ({ day: i + 1, ...p }));
  if (!headline || !summary || priorities.length === 0 || plan.length < 3) return null;
  return { headline, summary, strengths, priorities, plan, examTip: text(o.examTip, 320) };
}
