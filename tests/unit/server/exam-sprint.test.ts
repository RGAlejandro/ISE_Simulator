import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/prisma")).prismaMock }));
vi.mock("@/lib/learner-profile-server", () => ({ loadLearnerProfile: vi.fn() }));

import { db, resetDb } from "../helpers/prisma";
import { loadLearnerProfile } from "@/lib/learner-profile-server";
import { errorOverview, type LearnerProfile } from "@/lib/learner-profile";
import { computeReadiness } from "@/lib/readiness";
import { examFormat, loadExamSprint } from "@/lib/exam-sprint-server";

const now = new Date("2026-11-30T10:00:00Z");
const examDate = new Date("2026-12-02T00:00:00Z");
const user = { id: "u1", examDate, examLevel: "ISE_III" as const, examModules: "BOTH" as const, targetBand: "PASS" as const };
const sheet = {
  message: "Calm.",
  rules: [],
  phrases: ["a", "b", "c", "d"].map((p) => ({ phrase: p, use: "" })),
  topicQuestions: [{ question: "Why?", tip: "", opener: "" }],
  topicRisks: [],
};

function profile(over: Partial<LearnerProfile> = {}): LearnerProfile {
  return {
    level: "ISE_III", cefr: "C1",
    goal: { examDate: "2026-12-02", daysLeft: 2, modules: "BOTH", target: "PASS" },
    evidence: 0, evidenceBySkill: { reading: 0, writing: 0, speaking: 0, listening: 0 },
    readiness: null, errors: errorOverview([]), criteria: [], strengths: [], weaknesses: [], lessons: [],
    examiner: { writingStrengths: [], writingNextSteps: [], oralSuggestions: [] },
    vocabulary: { saved: 0, learned: 0, struggling: [] },
    ...over,
  };
}

function activity(counts: Partial<Record<"mock" | "topic" | "writing" | "listening" | "mistakes" | "vocabulary", number>> = {}) {
  db("writtenExam", "count").mockResolvedValue(counts.mock ?? 0);
  db("oralExam", "count").mockResolvedValue(counts.topic ?? 0);
  db("writingDraft", "count").mockResolvedValue(counts.writing ?? 0);
  db("listeningSession", "count").mockResolvedValue(counts.listening ?? 0);
  db("grammarSession", "count").mockResolvedValue(counts.mistakes ?? 0);
  db("reviewLog", "count").mockResolvedValue(counts.vocabulary ?? 0);
}

beforeEach(() => {
  resetDb();
  vi.clearAllMocks();
  vi.mocked(loadLearnerProfile).mockResolvedValue(profile());
  db("oralExam", "findFirst").mockResolvedValue(null);
  db("examSheet", "findFirst").mockResolvedValue(null);
});

describe("exam sprint loader", () => {
  it("needs an exam date and level", async () => {
    expect(await loadExamSprint({ ...user, examDate: null }, now)).toBeNull();
    expect(await loadExamSprint({ ...user, examLevel: null }, now)).toBeNull();
  });

  it("ticks off what was done in each window", async () => {
    activity({ mock: 1, listening: 2, vocabulary: 5 });
    const s = await loadExamSprint(user, now);
    expect(s).toMatchObject({ level: "ISE_III", levelLabel: "ISE III (C1)", examDate: "2026-12-02", daysLeft: 2, stage: "rehearsal", topic: "", sheet: null });
    expect(Object.fromEntries(s!.items.map((i) => [i.task, i.done]))).toEqual({
      mock: true, topic: false, writing: false, listening: true, mistakes: false, vocabulary: true,
    });
    // With no evidence yet, the welcome's order: writing, speaking, reading, listening.
    expect(s!.items.filter((i) => i.block === "rehearsal").map((i) => i.task)).toEqual(["mock", "writing", "topic", "listening"]);

    const rehearsal = { gte: new Date("2026-11-25T00:00:00Z") };
    const eve = new Date("2026-12-01T00:00:00Z");
    expect(db("writtenExam", "count")).toHaveBeenCalledWith({ where: { userId: "u1", mode: "FULL", status: "EVALUATED", createdAt: rehearsal } });
    expect(db("oralExam", "count")).toHaveBeenCalledWith({ where: { userId: "u1", status: "EVALUATED", selectedTasks: { has: "TOPIC" }, createdAt: rehearsal } });
    expect(db("grammarSession", "count")).toHaveBeenCalledWith({ where: { userId: "u1", exerciseType: { in: ["quiz", "lesson"] }, completedAt: { gte: eve } } });
    expect(db("reviewLog", "count")).toHaveBeenCalledWith({ where: { userId: "u1", createdAt: { gte: eve } } });
  });

  it("orders the rehearsal by the weakest skill and starts from the learner's Topic", async () => {
    activity();
    const report = computeReadiness(
      [
        { skill: "writing", value: 80, weight: 1, at: now, source: "writingLab" },
        { skill: "speaking", value: 30, weight: 1, at: now, source: "oralExam" },
      ],
      [],
      { now },
    );
    vi.mocked(loadLearnerProfile).mockResolvedValue(profile({ readiness: report }));
    db("oralExam", "findFirst").mockResolvedValue({ topicGeneral: "Fast fashion", topicDetailed: "Why we buy so much" });
    const s = await loadExamSprint(user, now);
    expect(s!.items[0].task).toBe("topic");
    expect(s!.topic).toBe("Fast fashion\n\nWhy we buy so much");
  });

  it("keeps the last sheet for the same level only", async () => {
    activity();
    db("examSheet", "findFirst").mockResolvedValue({ level: "ISE_III", content: sheet, createdAt: now, locale: "es", topic: "My topic" });
    const s = await loadExamSprint(user, now);
    expect(s!.sheet).toEqual({ content: sheet, createdAt: now.toISOString(), locale: "es", topic: "My topic" });
    expect(s!.topic).toBe("My topic");

    db("examSheet", "findFirst").mockResolvedValue({ level: "ISE_II", content: sheet, createdAt: now, locale: "es", topic: "Old" });
    expect((await loadExamSprint(user, now))!.sheet).toBeNull();
  });

  it("describes the official format of the level", () => {
    const f = examFormat("ISE_III");
    expect(f).toMatchObject({ rwMinutes: 120, task3Words: { min: 200, max: 230 }, task4Words: { min: 200, max: 230 } });
    expect(f.oral).toEqual([
      { task: "TOPIC", minutes: 8 },
      { task: "COLLABORATIVE", minutes: 4 },
      { task: "CONVERSATION", minutes: 3 },
      { task: "LISTENING", minutes: 8 },
    ]);
    expect(f.subjectAreas).toHaveLength(12);
    expect(f.genres).toContain("essay");
    expect(examFormat("ISE_I").oral.map((o) => o.task)).toEqual(["TOPIC", "CONVERSATION", "LISTENING"]);
  });
});
