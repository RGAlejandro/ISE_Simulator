import { SKILLS, type ExamModulesValue, type Skill } from "@/lib/readiness";
import type { ErrorOverview } from "@/lib/learner-profile";
import type { ExamLevel } from "@/types";

/**
 * Exam sprint: the last days before the exam as a short dated plan that ticks
 * itself off from the learner's activity, plus a personal cheat sheet (their
 * own mistakes, the exam format and, from the AI, likely questions on their
 * Topic and C1 phrases for their weak points).
 */

const DAY_MS = 86_400_000;
/** The final rehearsal counts from a week before the exam. */
export const REHEARSAL_DAYS = 7;
/** Days before the exam the dashboard starts pointing to the plan. */
export const SPRINT_BANNER_DAYS = 14;
export const SHEET_MISTAKES = 5;
export const MAX_SHEETS_PER_DAY = 3;
export const MAX_TOPIC_CHARS = 3000;

export type SprintStage = "early" | "rehearsal" | "eve" | "examDay" | "past";
export type SprintBlock = "rehearsal" | "eve";
export type SprintTask = "mock" | "writing" | "topic" | "listening" | "mistakes" | "vocabulary";
export type SprintActivity = Record<SprintTask, boolean>;

export interface SprintItem {
  task: SprintTask;
  block: SprintBlock;
  done: boolean;
  href: string;
}

export function sprintStage(daysLeft: number): SprintStage {
  if (daysLeft < 0) return "past";
  if (daysLeft === 0) return "examDay";
  if (daysLeft === 1) return "eve";
  return daysLeft <= REHEARSAL_DAYS ? "rehearsal" : "early";
}

/** Since when each block's work counts. The exam date is a calendar day at UTC midnight. */
export function sprintWindows(examDate: Date): { rehearsalSince: Date; eveSince: Date } {
  const t = examDate.getTime();
  return { rehearsalSince: new Date(t - REHEARSAL_DAYS * DAY_MS), eveSince: new Date(t - DAY_MS) };
}

export function sprintHref(task: SprintTask, level: ExamLevel): string {
  switch (task) {
    case "mock": return "/practice?start=written";
    case "writing": return `/writing?level=${level}`;
    case "topic": return `/exam/oral/setup?mode=live&level=${level}`;
    case "listening": return "/practice?start=listening";
    case "mistakes": return "/quiz";
    case "vocabulary": return "/vocabulary/review";
  }
}

const TASK_SKILLS: Record<SprintTask, Skill[]> = {
  mock: ["reading", "writing"],
  writing: ["writing"],
  topic: ["speaking"],
  listening: ["listening"],
  mistakes: [],
  vocabulary: [],
};
const REHEARSAL: Record<ExamModulesValue, SprintTask[]> = {
  BOTH: ["mock", "topic", "writing", "listening"],
  READING_WRITING: ["mock", "writing"],
  SPEAKING_LISTENING: ["topic", "listening"],
};

/** With no evidence yet, the order the welcome uses. */
export const DEFAULT_WEAKEST_FIRST: Skill[] = ["writing", "speaking", "reading", "listening"];

/** Skills from the lowest chance of passing to the highest. */
export function weakestFirst(report: { skills: { skill: Skill; pPass: number }[] } | null | undefined): Skill[] {
  return report ? [...report.skills].sort((a, b) => a.pPass - b.pPass).map((s) => s.skill) : DEFAULT_WEAKEST_FIRST;
}

/** The plan only takes over the dashboard's week plan in the last week (before that it can't tick anything off yet). */
export const sprintOnDashboard = (stage: SprintStage) => stage === "rehearsal" || stage === "eve";

/** The rehearsal for the module(s) still to pass, weakest skill first, then the light review for the eve. */
export function sprintPlan(o: { modules: ExamModulesValue; level: ExamLevel; weakestFirst: Skill[]; activity: SprintActivity }): SprintItem[] {
  const rank = (task: SprintTask) =>
    Math.min(...TASK_SKILLS[task].map((s) => (o.weakestFirst.includes(s) ? o.weakestFirst.indexOf(s) : SKILLS.length)));
  const item = (task: SprintTask, block: SprintBlock): SprintItem => ({ task, block, done: o.activity[task], href: sprintHref(task, o.level) });
  return [
    ...[...REHEARSAL[o.modules]].sort((a, b) => rank(a) - rank(b)).map((t) => item(t, "rehearsal")),
    item("mistakes", "eve"),
    item("vocabulary", "eve"),
  ];
}

// ─── Cheat sheet ─────────────────────────────────────────────────────────────

export interface SheetMistake {
  tag: string;
  count: number;
  quote: string;
  correction: string;
  explanation: string;
}

/** The learner's recurring mistakes still worth watching on the day, most frequent first. */
export function sheetMistakes(errors: ErrorOverview): SheetMistake[] {
  return errors.tags
    .filter((t) => t.tag !== "other" && t.status !== "fixed")
    .slice(0, SHEET_MISTAKES)
    .map((t) => ({
      tag: t.tag,
      count: t.count,
      quote: t.examples[0]?.quote ?? "",
      correction: t.examples[0]?.correction ?? "",
      explanation: t.examples[0]?.explanation ?? "",
    }));
}

/** How to build each writing genre (in English, the language they'll write in). */
export const GENRE_GUIDE: Record<string, string> = {
  article: "Catchy title. Hook the reader (question, fact, anecdote). 2-3 paragraphs, one idea each, with examples. Close by speaking to the reader.",
  essay: "Intro: context + your thesis. One paragraph per argument (topic sentence + support). The other side, then rebut it. Conclusion: restate your view, no new ideas.",
  report: "Title + purpose. Short headed sections with the findings. Neutral, impersonal tone (passive, nominalisation). End with clear recommendations.",
  review: "Title. What it is, where, who it's by. What works. What doesn't. Recommendation: who it's for.",
  "formal letter": "Dear Mr/Ms X (Dear Sir or Madam). Reason for writing first. One paragraph per point. I look forward to hearing from you. Yours sincerely / faithfully.",
  "formal email": "Clear subject line. Dear Mr/Ms X. Purpose in the first sentence. One paragraph per point. Polite close: Kind regards.",
  "informal letter": "Hi / Dear + first name. React to their news. One paragraph per point. Ask something back. Best wishes / Take care.",
  "informal email": "Hi + first name. React to their news. One paragraph per point. Ask something back. Speak soon / Cheers.",
  // Foundation's genres.
  "descriptive essay": "Title. Say what you're describing and why it matters to you. One paragraph per aspect, with specific detail. Close with your impression or feeling.",
  "article (magazine or online)": "Catchy title. Hook the reader with a question or a surprising fact. Two or three short paragraphs, one idea each. End by speaking to the reader.",
  "informal or neutral email or letter": "Greeting (Hi / Dear + name). Say why you're writing. One paragraph per point, friendly but clear. Ask something back. Best wishes / Kind regards.",
  // ISE IV's own genres.
  proposal: "Title + purpose. Background: the situation or problem. Each suggestion in a headed section, with its benefits. Likely objections and how to meet them. A clear recommendation.",
  critique: "Introduce the work (what, by whom, context). Weigh its strengths and weaknesses with evidence. Place it in context or compare it. A balanced overall judgement.",
};

/** The AI part of the cheat sheet. */
export interface ExamSheet {
  /** To read on the morning of the exam. */
  message: string;
  /** One line per mistake tag of the learner's. */
  rules: { tag: string; rule: string }[];
  phrases: { phrase: string; use: string }[];
  topicQuestions: { question: string; tip: string; opener: string }[];
  topicRisks: string[];
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const items = (v: unknown) => (Array.isArray(v) ? v : []).map((x) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {}));

/** Validate the model's sheet (or a stored one); rules only for the learner's own tags. Null if unusable. */
export function sanitizeSheet(raw: unknown, tags: readonly string[]): ExamSheet | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const rules: ExamSheet["rules"] = [];
  for (const r of items(o.rules)) {
    const tag = text(r.tag, 40);
    const rule = text(r.rule, 240);
    if (rule && tags.includes(tag) && !rules.some((x) => x.tag === tag)) rules.push({ tag, rule });
  }
  const phrases = items(o.phrases)
    .map((p) => ({ phrase: text(p.phrase, 140), use: text(p.use, 120) }))
    .filter((p) => p.phrase)
    .slice(0, 12);
  const topicQuestions = items(o.topicQuestions)
    .map((q) => ({ question: text(q.question, 240), tip: text(q.tip, 200), opener: text(q.opener, 160) }))
    .filter((q) => q.question)
    .slice(0, 8);
  const topicRisks = (Array.isArray(o.topicRisks) ? o.topicRisks : []).map((r) => text(r, 240)).filter(Boolean).slice(0, 3);
  const message = text(o.message, 500);
  if (!message || phrases.length < 4) return null;
  return { message, rules: rules.slice(0, SHEET_MISTAKES), phrases, topicQuestions, topicRisks };
}

/** jsPDF's built-in fonts only cover Latin-1: swap typographic characters for plain ones. */
export function pdfSafe(s: string): string {
  return s
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/\u2022/g, "-")
    .replace(/[^\t\n\r\u0020-\u00FF]/g, "");
}
