/**
 * The exam guide (/tips): how Trinity ISE works, task by task. Pure data and
 * helpers: the sections and their order, the exam minute by minute, the
 * "myth or fact" answers and the before/after examples (texts in English, the
 * language of the exam; the notes on each mistake live in the dictionaries).
 */

import type { ExamModulesValue } from "@/lib/readiness";
import type { WritingIssue, WritingIssueCategory } from "@/types";

export type GuideModule = "RW" | "SL";
export type GuideSectionKey = "readingTasks" | "readingIntoWriting" | "extendedWriting" | "oralTopic" | "oralConversation" | "examStrategy";

export interface GuideSection {
  slug: string;
  key: GuideSectionKey;
  /** The module the section belongs to; null = the whole exam. */
  module: GuideModule | null;
  /** Where to practise what the section explains. */
  href: string;
}

export const GUIDE_SECTIONS: GuideSection[] = [
  { slug: "reading-tasks", key: "readingTasks", module: "RW", href: "/practice?start=reading" },
  { slug: "reading-into-writing", key: "readingIntoWriting", module: "RW", href: "/writing?type=READING_INTO_WRITING" },
  { slug: "extended-writing", key: "extendedWriting", module: "RW", href: "/writing?type=EXTENDED_WRITING" },
  { slug: "oral-topic", key: "oralTopic", module: "SL", href: "/exam/oral/setup?mode=live" },
  { slug: "oral-conversation", key: "oralConversation", module: "SL", href: "/exam/oral/setup?mode=live" },
  { slug: "exam-strategy", key: "examStrategy", module: null, href: "/practice" },
];

/** Where the writing genres are explained. */
export const GENRES_SLUG = "genres";

export const guideModule = (m: ExamModulesValue | null | undefined): GuideModule | null =>
  m === "READING_WRITING" ? "RW" : m === "SPEAKING_LISTENING" ? "SL" : null;

/**
 * The sections to show, in reading order: the learner's module first, then the
 * other one, then the general strategy. A module filter keeps only its sections.
 */
export function orderSections(goal: GuideModule | null, filter: "all" | GuideModule = "all"): GuideSection[] {
  const rank = (s: GuideSection) => (s.module === null ? 2 : goal && s.module !== goal ? 1 : 0);
  return GUIDE_SECTIONS
    .filter((s) => filter === "all" || s.module === filter)
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i)
    .map(({ s }) => s);
}

// ─── The exam, minute by minute ──────────────────────────────────────────────

/** Trinity's sample papers suggest about 20 minutes per reading task; the rest goes to the two writings. */
export const READING_TASK_MINUTES = 20;

export type TimelineKey = "task1" | "task2" | "task3" | "task4" | "TOPIC" | "COLLABORATIVE" | "CONVERSATION" | "LISTENING";

export interface TimelineStep {
  key: TimelineKey;
  /** Minutes from the start of the module. */
  from: number;
  to: number;
  /** The guide section that explains the task, if any. */
  section: string | null;
}

function cumulative(items: { key: TimelineKey; minutes: number; section: string | null }[]): TimelineStep[] {
  let at = 0;
  return items.map(({ key, minutes, section }) => {
    const step = { key, from: at, to: at + minutes, section };
    at += minutes;
    return step;
  });
}

/** Reading & Writing: two reading tasks, then the two writings sharing what's left. */
export function rwTimeline(rwMinutes: number): TimelineStep[] {
  const writing = Math.max(0, Math.round((rwMinutes - 2 * READING_TASK_MINUTES) / 2));
  return cumulative([
    { key: "task1", minutes: READING_TASK_MINUTES, section: "reading-tasks" },
    { key: "task2", minutes: READING_TASK_MINUTES, section: "reading-tasks" },
    { key: "task3", minutes: writing, section: "reading-into-writing" },
    { key: "task4", minutes: writing, section: "extended-writing" },
  ]);
}

const ORAL_SECTION: Record<string, string | null> = {
  TOPIC: "oral-topic",
  COLLABORATIVE: "oral-conversation",
  CONVERSATION: "oral-conversation",
  LISTENING: null,
};

/** Speaking & Listening: the level's tasks in exam order, with their minutes. */
export function slTimeline(oral: readonly { task: string; minutes: number }[]): TimelineStep[] {
  return cumulative(
    oral
      .filter((o) => o.task in ORAL_SECTION)
      .map((o) => ({ key: o.task as TimelineKey, minutes: o.minutes, section: ORAL_SECTION[o.task] })),
  );
}

/** How far a reader has scrolled through a block (0–1): it fills as the block passes a line 60% down the screen. */
export function scrollProgress(top: number, height: number, viewport: number, line = 0.6): number {
  if (height <= 0) return 0;
  return Math.min(1, Math.max(0, (viewport * line - top) / height));
}

// ─── Myth or fact ────────────────────────────────────────────────────────────

/** Whether each statement of a section's quiz is true (the statements and explanations are in the dictionaries). */
export const QUIZ_ANSWERS: Record<GuideSectionKey, readonly [boolean, boolean, boolean]> = {
  readingTasks: [false, false, true],
  readingIntoWriting: [false, false, false],
  extendedWriting: [false, false, false],
  oralTopic: [false, true, false],
  oralConversation: [false, true, true],
  examStrategy: [false, true, true],
};

/** Sections whose quiz has been answered, kept in the reader's browser. */
export const GUIDE_READ_KEY = "ise-guide-read";

/** The sections marked as read, from what was stored (anything unknown is dropped). */
export function parseRead(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    const known = new Set(GUIDE_SECTIONS.map((s) => s.slug));
    return [...new Set(v.filter((x): x is string => typeof x === "string" && known.has(x)))];
  } catch {
    return [];
  }
}

/** What to store once `slug` has been read. */
export const withRead = (raw: string | null | undefined, slug: string) => JSON.stringify(parseRead(JSON.stringify([...parseRead(raw), slug])));

// ─── Before / after ──────────────────────────────────────────────────────────

export interface ExampleMistake {
  quote: string;
  correction: string;
  tag: string;
  category: WritingIssueCategory;
}

export interface GuideExample {
  before: string;
  after: string;
  /** In the order they appear; their notes are dict.tips.examples[key].notes, same order. */
  mistakes: ExampleMistake[];
}

export const GUIDE_EXAMPLES: Record<"readingIntoWriting" | "extendedWriting", GuideExample> = {
  readingIntoWriting: {
    before:
      "Text A says that \"remote work increases productivity by 13 per cent\". Text B says that remote workers feel lonely. Text C says that companies save money on offices.",
    after:
      "Working from home appears to make staff noticeably more productive, and employers, for their part, save on office costs. However, the picture is not entirely positive: many remote workers report feeling isolated, which suggests that a hybrid model may offer the best of both worlds.",
    mistakes: [
      { quote: "\"remote work increases productivity by 13 per cent\"", correction: "working from home appears to make staff noticeably more productive", tag: "word-choice", category: "vocabulary" },
      { quote: "Text B says that", correction: "However, the picture is not entirely positive:", tag: "linking", category: "cohesion" },
      { quote: "Text C says that", correction: "and employers, for their part,", tag: "linking", category: "cohesion" },
    ],
  },
  extendedWriting: {
    before:
      "Nowadays, many people thinks that social media is bad for teenagers. In my opinion, it depends of how they use it. If they use it for learn, it can be very useful, but if they spend all the day scrolling, it is a big problem. Moreover, a lot of informations online are not true.",
    after:
      "Many people believe that social media is harmful to teenagers. In my view, it depends on how they use it: used to learn, it can be a powerful tool; spent scrolling all day, it becomes a real problem. What is more, much of the information online is simply not true.",
    mistakes: [
      { quote: "thinks", correction: "think", tag: "subject-verb-agreement", category: "grammar" },
      { quote: "depends of", correction: "depends on", tag: "prepositions", category: "grammar" },
      { quote: "for learn", correction: "to learn", tag: "verb-form", category: "grammar" },
      { quote: "all the day", correction: "all day", tag: "articles", category: "grammar" },
      { quote: "a lot of informations online are", correction: "a lot of the information online is", tag: "countable-uncountable", category: "grammar" },
    ],
  },
};

/** The example's mistakes located in its text, as the Writing Lab marks them (each searched after the previous one). */
export function locateMistakes(text: string, mistakes: readonly ExampleMistake[], notes: readonly string[] = []): WritingIssue[] {
  const out: WritingIssue[] = [];
  let from = 0;
  mistakes.forEach((m, i) => {
    const start = text.indexOf(m.quote, from);
    if (start < 0) return;
    out.push({ start, end: start + m.quote.length, quote: m.quote, correction: m.correction, category: m.category, tag: m.tag, explanation: notes[i] ?? "" });
    from = start + m.quote.length;
  });
  return out;
}

/** Spoken answers: a weak one and one that gives the examiner something to assess (why: dict.tips.examples[key].why). */
export const ORAL_EXAMPLES: Record<"oralTopic" | "oralConversation", { question: string; before: string; after: string }> = {
  oralTopic: {
    question: "Why did you choose this topic?",
    before: "Because I like it. It is interesting.",
    after: "Well, I've always been fascinated by how cities deal with traffic. I grew up in Madrid, where it's a daily headache, so I wanted to look at what actually works, like low-emission zones.",
  },
  oralConversation: {
    question: "Do you think young people read less than they used to?",
    before: "Yes, I think yes. They use the phone.",
    after: "To some extent, yes, but I'd say they read differently rather than less. They might not pick up a novel, yet they read a lot on their phones, from news to long threads. What's your view?",
  },
};
