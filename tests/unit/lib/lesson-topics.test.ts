import { describe, expect, it } from "vitest";
import { MAX_LESSON_TOPIC, TOPIC_PREFIX, cleanLessonTopic, lessonFocus, topicFocus } from "@/lib/teacher";
import { sanitizeTutorResponse } from "@/lib/tutor";
import { getTutorSystemPrompt } from "@/lib/prompts/tutor";

describe("lessons on any topic", () => {
  it("keeps a topic to one clean, bounded line with letters in it", () => {
    expect(cleanLessonTopic("  Preposiciones de tiempo:\n in, on, at ")).toBe("Preposiciones de tiempo: in, on, at");
    expect(cleanLessonTopic("<b>Inversion</b> {x}")).toBe("b Inversion /b x");
    expect(cleanLessonTopic("x".repeat(200))).toHaveLength(MAX_LESSON_TOPIC);
    expect(cleanLessonTopic("123 !!")).toBe("");
    expect(cleanLessonTopic(42)).toBe("");
  });

  it("reads a stored focus: an error type, a free topic, or nothing", () => {
    expect(lessonFocus("prepositions")).toEqual({ kind: "tag", tag: "prepositions" });
    expect(lessonFocus(topicFocus("Used to vs would"))).toEqual({ kind: "topic", topic: "Used to vs would" });
    expect(topicFocus("  Used to\nvs would ")).toBe(`${TOPIC_PREFIX}Used to vs would`);
    expect(lessonFocus(`${TOPIC_PREFIX}  `)).toBeNull();
    expect(lessonFocus("other")).toBeNull();
    expect(lessonFocus(null)).toBeNull();
  });
});

describe("tutor: proposing a lesson", () => {
  it("keeps one lesson per answer, with a clean topic and a known error type or none", () => {
    const r = sanitizeTutorResponse({
      reply: "In for months, on for days, at for times. ¿Te preparo una lección?",
      actions: [
        { type: "start_lesson", topic: "Preposiciones de tiempo", focus: "prepositions" },
        { type: "start_lesson", topic: "Otra", focus: null },
        { type: "practice", module: "grammar", label: "Teacher" },
      ],
    });
    expect(r.actions).toEqual([
      { type: "start_lesson", topic: "Preposiciones de tiempo", focus: "prepositions" },
      { type: "practice", module: "grammar", label: "Teacher", href: "/grammar" },
    ]);
  });

  it("drops a lesson without a usable topic and an unknown error type", () => {
    const r = sanitizeTutorResponse({
      reply: "x",
      actions: [{ type: "start_lesson", topic: "  ", focus: "prepositions" }, { type: "start_lesson", topic: "Inversion", focus: "grammar-stuff" }],
    });
    expect(r.actions).toEqual([{ type: "start_lesson", topic: "Inversion", focus: null }]);
  });

  it("tells the tutor when to offer a lesson and to ask first", () => {
    const p = getTutorSystemPrompt({
      today: "2026-12-01", firstName: null,
      goal: { level: null, examDate: null, daysLeft: null, phase: null, modulesToPass: "BOTH", targetBand: "PASS" },
      readiness: null, recentAttempts: [], writingErrors: { textsAnalysed: 0, top: [] },
      vocabulary: { lists: [], saved: 0, dueForReviewToday: 0, notStartedYet: 0, learned: 0, struggling: [], alreadySaved: [] },
    }, { locale: "es", photoCount: 0 });
    expect(p).toContain('"start_lesson"');
    expect(p).toMatch(/End your reply asking whether they'd like the lesson/);
    expect(p).toContain("prepositions, ");
    expect(p).toContain('{"type":"start_lesson","topic":string,"focus":string|null}');
  });
});
