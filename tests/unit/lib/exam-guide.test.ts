import { describe, expect, it } from "vitest";
import {
  GUIDE_EXAMPLES,
  GUIDE_SECTIONS,
  QUIZ_ANSWERS,
  guideModule,
  locateMistakes,
  orderSections,
  parseRead,
  rwTimeline,
  scrollProgress,
  slTimeline,
  withRead,
} from "@/lib/exam-guide";
import { GENRE_GUIDE } from "@/lib/exam-sprint";
import { getLevelSpec } from "@/lib/prompts/written-exam";
import { EXAM_LEVELS } from "@/lib/constants";
import { en } from "@/i18n/dictionaries/en";
import { es } from "@/i18n/dictionaries/es";
import { fr } from "@/i18n/dictionaries/fr";
import type { ExamLevel } from "@/types";

const slugs = (xs: { slug: string }[]) => xs.map((s) => s.slug);

describe("exam guide sections", () => {
  it("maps the learner's goal to a module", () => {
    expect(guideModule("READING_WRITING")).toBe("RW");
    expect(guideModule("SPEAKING_LISTENING")).toBe("SL");
    expect(guideModule("BOTH")).toBeNull();
    expect(guideModule(null)).toBeNull();
  });

  it("puts the learner's module first and the general strategy last", () => {
    expect(slugs(orderSections(null))).toEqual(slugs(GUIDE_SECTIONS));
    expect(slugs(orderSections("SL"))).toEqual(["oral-topic", "oral-conversation", "reading-tasks", "reading-into-writing", "extended-writing", "exam-strategy"]);
    expect(slugs(orderSections("RW"))).toEqual(slugs(GUIDE_SECTIONS));
  });

  it("shows only one module's sections when filtered", () => {
    expect(slugs(orderSections(null, "RW"))).toEqual(["reading-tasks", "reading-into-writing", "extended-writing"]);
    expect(slugs(orderSections("RW", "SL"))).toEqual(["oral-topic", "oral-conversation"]);
  });
});

describe("the exam, minute by minute", () => {
  it("gives the reading tasks 20 minutes each and shares the rest between the writings", () => {
    expect(rwTimeline(120)).toEqual([
      { key: "task1", from: 0, to: 20, section: "reading-tasks" },
      { key: "task2", from: 20, to: 40, section: "reading-tasks" },
      { key: "task3", from: 40, to: 80, section: "reading-into-writing" },
      { key: "task4", from: 80, to: 120, section: "extended-writing" },
    ]);
    expect(rwTimeline(30).at(-1)!.to).toBe(40);
  });

  it("lays out the level's speaking tasks in order, each linked to its tips", () => {
    const steps = slTimeline([
      { task: "TOPIC", minutes: 8 }, { task: "COLLABORATIVE", minutes: 4 }, { task: "CONVERSATION", minutes: 3 }, { task: "LISTENING", minutes: 8 }, { task: "OTHER", minutes: 9 },
    ]);
    expect(steps.map((s) => [s.key, s.from, s.to, s.section])).toEqual([
      ["TOPIC", 0, 8, "oral-topic"], ["COLLABORATIVE", 8, 12, "oral-conversation"], ["CONVERSATION", 12, 15, "oral-conversation"], ["LISTENING", 15, 23, null],
    ]);
  });

  it("fills as the block passes 60% of the screen", () => {
    expect(scrollProgress(900, 500, 1000)).toBe(0);
    expect(scrollProgress(350, 500, 1000)).toBeCloseTo(0.5);
    expect(scrollProgress(-400, 500, 1000)).toBe(1);
    expect(scrollProgress(0, 0, 1000)).toBe(0);
  });
});

describe("myth or fact", () => {
  it("has three statements with an explanation per section, in every language", () => {
    for (const dict of [en, es, fr]) {
      for (const s of GUIDE_SECTIONS) {
        const quiz = dict.tips.section[s.key].quiz;
        expect(quiz).toHaveLength(QUIZ_ANSWERS[s.key].length);
        for (const [i, item] of quiz.entries()) {
          expect(item.q.length).toBeGreaterThan(10);
          // The explanation opens with the verdict, which must match the answer.
          const verdict = QUIZ_ANSWERS[s.key][i] ? dict.tips.quiz.fact : dict.tips.quiz.myth;
          expect(item.why.startsWith(verdict), `${s.key} #${i + 1}: "${item.why}"`).toBe(true);
        }
      }
    }
  });

  it("remembers which sections were read, ignoring anything unknown", () => {
    expect(parseRead(null)).toEqual([]);
    expect(parseRead("not json")).toEqual([]);
    expect(parseRead('{"a":1}')).toEqual([]);
    expect(parseRead('["oral-topic","nope",3,"oral-topic"]')).toEqual(["oral-topic"]);
    const once = withRead(null, "reading-tasks");
    expect(parseRead(withRead(once, "reading-tasks"))).toEqual(["reading-tasks"]);
    expect(parseRead(withRead(once, "exam-strategy"))).toEqual(["reading-tasks", "exam-strategy"]);
    expect(parseRead(withRead(once, "made-up"))).toEqual(["reading-tasks"]);
  });
});

describe("before and after", () => {
  it("finds every example mistake in its text, with its note", () => {
    for (const [key, ex] of Object.entries(GUIDE_EXAMPLES)) {
      const notes = en.tips.examples[key as keyof typeof GUIDE_EXAMPLES].notes;
      expect(notes).toHaveLength(ex.mistakes.length);
      const issues = locateMistakes(ex.before, ex.mistakes, notes);
      expect(issues).toHaveLength(ex.mistakes.length);
      for (const issue of issues) expect(ex.before.slice(issue.start, issue.end)).toBe(issue.quote);
      expect(issues.every((x, i) => i === 0 || x.start >= issues[i - 1].end)).toBe(true);
      expect(issues[0].explanation).toBe(notes[0]);
      for (const dict of [es, fr]) expect(dict.tips.examples[key as keyof typeof GUIDE_EXAMPLES].notes).toHaveLength(ex.mistakes.length);
    }
  });

  it("skips a mistake that isn't in the text and leaves notes optional", () => {
    const issues = locateMistakes("one two one", [
      { quote: "one", correction: "1", tag: "word-choice", category: "vocabulary" },
      { quote: "three", correction: "3", tag: "word-choice", category: "vocabulary" },
      { quote: "one", correction: "1", tag: "word-choice", category: "vocabulary" },
    ]);
    expect(issues.map((i) => [i.start, i.explanation])).toEqual([[0, ""], [8, ""]]);
  });
});

describe("writing genres", () => {
  it("explains how to build every genre of every level", () => {
    for (const l of EXAM_LEVELS) {
      const spec = getLevelSpec(l.value as ExamLevel);
      for (const g of new Set([...spec.writingTypes.riw, ...spec.writingTypes.ew])) expect(GENRE_GUIDE[g], `${l.value}: ${g}`).toBeTruthy();
    }
  });
});
