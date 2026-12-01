import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/prisma")).prismaMock }));
vi.mock("@/lib/readiness-server", () => ({ getReadiness: vi.fn(), loadReadinessEvidence: vi.fn() }));
vi.mock("@/lib/teams-server", () => ({ getStudentAssignments: vi.fn() }));
vi.mock("@/lib/srs-server", () => ({ getReviewQueue: vi.fn() }));
vi.mock("@/lib/user", async (orig) => ({ ...(await orig<typeof import("@/lib/user")>()), getDailyUsage: vi.fn() }));
vi.mock("@/lib/history-server", () => ({ loadActivityStats: vi.fn(), loadRecentExams: vi.fn() }));
vi.mock("@/lib/exam-sprint-server", () => ({ getSprintActivity: vi.fn() }));

import { db, resetDb } from "../helpers/prisma";
import { getReadiness, loadReadinessEvidence } from "@/lib/readiness-server";
import { getStudentAssignments } from "@/lib/teams-server";
import { getReviewQueue } from "@/lib/srs-server";
import { loadActivityStats, loadRecentExams } from "@/lib/history-server";
import { getSprintActivity } from "@/lib/exam-sprint-server";
import { computeReadiness } from "@/lib/readiness";
import { loadDashboardData } from "@/lib/dashboard-server";
import { buildTutorSnapshot } from "@/lib/tutor-context";

const now = new Date();
const user = (over: Record<string, unknown> = {}) => ({
  id: "u1", name: "Ana López", email: "a@x.com", plan: "FREE" as const, examDate: null, examLevel: null,
  examModules: "BOTH" as const, targetBand: "PASS" as const, subscription: null, ...over,
});
const report = () => computeReadiness(
  [{ skill: "writing", value: 60, weight: 1, at: now, source: "writingLab" }],
  [{ skill: "writing", key: "languageControl", value: 0.4, at: now }],
  { now },
);

const DAY = 86_400_000;
const stats = (over: Partial<Awaited<ReturnType<typeof loadActivityStats>>> = {}) => ({
  avgScore: null, bestScore: null, streak: 0, activity14: [], last7Count: 0, evaluatedCount: 0, totalExams: 0, ...over,
});
const row = (id: string, over: Record<string, unknown> = {}) => ({
  id, type: "written" as const, level: "ISE_III", status: "EVALUATED", score: 70, createdAt: now.toISOString(), ...over,
});

/** The week plan's queries with nothing done yet. */
function emptyWeekQueries() {
  for (const m of ["writtenExam", "oralExam", "writingDraft", "readingSession"]) db(m, "count").mockResolvedValue(0);
  db("reviewLog", "findMany").mockResolvedValue([]);
  db("writingDraft", "findFirst").mockResolvedValue(null);
  db("writingDraft", "findMany").mockResolvedValue([]);
  db("writingPractice", "findMany").mockResolvedValue([]);
}

beforeEach(() => {
  resetDb();
  vi.clearAllMocks();
  vi.mocked(loadActivityStats).mockResolvedValue(stats());
  vi.mocked(loadRecentExams).mockResolvedValue([]);
  vi.mocked(getStudentAssignments).mockResolvedValue([]);
  vi.mocked(getReviewQueue).mockResolvedValue({ due: 3, newLeft: 5, total: 8, reviewedToday: true });
});

describe("dashboard data", () => {
  it("works for a brand-new learner with no goal and no evidence", async () => {
    vi.mocked(getReadiness).mockResolvedValue({ level: null, report: null });
    const d = await loadDashboardData(user());
    expect(d.examPlan.goal).toBeNull();
    expect(d.examPlan.plan).toBeNull();
    expect(d.readiness).toBeNull();
    expect(d.stats).toMatchObject({ avgScore: null, bestScore: null, streak: 0 });
    expect(d).toMatchObject({ totalExams: 0, recentExams: [], unfinished: [] });
    expect(d.isPro).toBe(false);
    expect(loadActivityStats).toHaveBeenCalledWith("u1", expect.any(Date));
  });

  it("offers only the exams left halfway in the last two days, never a live session", async () => {
    vi.mocked(getReadiness).mockResolvedValue({ level: null, report: null });
    vi.mocked(loadActivityStats).mockResolvedValue(stats({ streak: 3, totalExams: 9 }));
    vi.mocked(loadRecentExams).mockResolvedValue([
      row("w1", { status: "IN_PROGRESS" }),
      row("o1", { type: "oral", status: "IN_PROGRESS", live: true }),
      row("w2"),
      row("w3", { status: "IN_PROGRESS", createdAt: new Date(now.getTime() - 3 * DAY).toISOString() }),
    ]);
    const d = await loadDashboardData(user(), now);
    expect(d.unfinished.map((e) => e.id)).toEqual(["w1"]);
    expect(d.recentExams).toHaveLength(4);
    expect(d.totalExams).toBe(9);
    expect(d.stats).not.toHaveProperty("totalExams");
    expect(d.stats.streak).toBe(3);
  });

  it("builds the week plan", async () => {
    vi.mocked(getReadiness).mockResolvedValue({ level: "ISE_III", report: report() });
    const examDate = new Date(now.getTime() + 10 * 86_400_000);
    db("writingDraft", "count").mockResolvedValue(1);
    db("reviewLog", "findMany").mockResolvedValue([{ createdAt: now }, { createdAt: now }]);
    db("readingSession", "count").mockResolvedValue(1);
    db("writtenExam", "count").mockResolvedValue(1);
    db("oralExam", "count").mockResolvedValue(0);
    db("writingDraft", "findFirst").mockResolvedValue({ practice: { id: "p1", genre: "article" } });
    db("writingDraft", "findMany").mockResolvedValue([{ score: 2 }, { score: 1.5 }]);
    db("writingPractice", "findMany").mockResolvedValue([
      { genre: "article", taskType: "READING_INTO_WRITING" }, { genre: "essay", taskType: "EXTENDED_WRITING" }, { genre: "essay", taskType: "EXTENDED_WRITING" },
    ]);

    const d = await loadDashboardData(user({ plan: "ADMIN", examDate, examLevel: "ISE_III", examModules: "READING_WRITING" }));
    expect(d.isPro).toBe(true);
    const plan = d.examPlan.plan!;
    expect(plan.phase).toBe("simulate");
    expect(plan.targets.map((t) => t.key)).not.toContain("oral");
    expect(plan.dueToday).toBe(8);
    expect(plan.wroteToday).toEqual({ practiceId: "p1", genre: "article" });
    expect(plan.suggestion.taskType).toBe("READING_INTO_WRITING");
    expect(plan.writingScores).toEqual([1.5, 2]);
    // Ten days out the exam plan is in the header, but the weekly targets are still the plan here.
    expect(plan.sprint).toBeNull();
    expect(getSprintActivity).not.toHaveBeenCalled();
    expect(d.readiness?.levelLabel).toBe("ISE III (C1)");
  });

  it("swaps the weekly targets for the exam plan's checklist in the last week", async () => {
    vi.mocked(getReadiness).mockResolvedValue({ level: "ISE_III", report: report() });
    emptyWeekQueries();
    vi.mocked(getSprintActivity).mockResolvedValue({ mock: true, topic: false, writing: false, listening: false, mistakes: false, vocabulary: false });
    const examDate = new Date(now.getTime() + 5 * DAY);
    const d = await loadDashboardData(user({ examDate, examLevel: "ISE_III", examModules: "READING_WRITING" }));
    const sprint = d.examPlan.plan!.sprint!;
    expect(sprint.stage).toBe("rehearsal");
    expect(getSprintActivity).toHaveBeenCalledWith("u1", examDate);
    expect(sprint.items.map((i) => [i.task, i.done])).toEqual([
      ["mock", true], ["writing", false], ["mistakes", false], ["vocabulary", false],
    ]);
  });

  it("drops writing and the mock for a Speaking & Listening goal", async () => {
    vi.mocked(getReadiness).mockResolvedValue({ level: null, report: null });
    emptyWeekQueries();
    const d = await loadDashboardData(user({ examDate: new Date(now.getTime() + 20 * 86_400_000), examLevel: "ISE_II", examModules: "SPEAKING_LISTENING" }));
    const keys = d.examPlan.plan!.targets.map((t) => t.key);
    expect(keys).not.toContain("writing");
    expect(keys).not.toContain("mock");
    expect(d.examPlan.plan!.wroteToday).toBeNull();
  });
});

describe("tutor snapshot", () => {
  function vocabQueries() {
    db("vocabularyList", "findMany").mockResolvedValue([{ name: "A very long list name that keeps going and going", _count: { words: 12 } }]);
    db("savedWord", "count").mockResolvedValueOnce(40).mockResolvedValueOnce(4).mockResolvedValueOnce(10).mockResolvedValueOnce(8);
    db("savedWord", "findMany").mockResolvedValueOnce([{ english: "thrive" }]).mockResolvedValueOnce([{ english: "thrive" }, { english: "give up" }]);
  }

  it("summarises goal, readiness, recent work, errors and vocabulary", async () => {
    db("user", "findUnique").mockResolvedValue({ name: "Ana López", examLevel: "ISE_III", examDate: new Date(now.getTime() + 7 * 86_400_000), examModules: "READING_WRITING", targetBand: "MERIT" });
    vi.mocked(getReadiness).mockResolvedValue({ level: "ISE_III", report: report() });
    vi.mocked(loadReadinessEvidence).mockResolvedValue({
      observations: [
        { skill: "writing", value: 61.4, weight: 1, at: now, source: "writingLab" },
        { skill: "speaking", value: 50, weight: 1, at: now, source: "oralExam" },
      ],
      criteria: [],
    });
    db("writingDraft", "findMany").mockResolvedValue([
      { feedback: { issues: [{ tag: "articles", quote: "a".repeat(200), correction: "b", explanation: "" }] } },
      { feedback: null },
    ]);
    vocabQueries();
    const s = await buildTutorSnapshot("u1", now);
    expect(s.firstName).toBe("Ana");
    expect(s.goal).toMatchObject({ level: "ISE_III", daysLeft: 7, phase: "simulate", modulesToPass: "READING_WRITING", targetBand: "MERIT" });
    expect(s.readiness?.skills.map((x) => x.skill)).toEqual(["reading", "writing", "speaking", "listening"]);
    expect(s.recentAttempts).toEqual(expect.arrayContaining([expect.objectContaining({ skill: "writing", score: 61 })]));
    expect(s.writingErrors.textsAnalysed).toBe(2);
    expect(s.writingErrors.top[0].examples[0].wrote.endsWith("…")).toBe(true);
    expect(s.vocabulary).toMatchObject({ saved: 40, dueForReviewToday: 4, notStartedYet: 10, learned: 8, struggling: ["thrive"], alreadySaved: ["thrive", "give up"] });
    expect(s.vocabulary.lists[0].name.length).toBeLessThanOrEqual(40);
  });

  it("copes with a learner who has nothing yet", async () => {
    db("user", "findUnique").mockResolvedValue(null);
    vi.mocked(getReadiness).mockResolvedValue({ level: null, report: null });
    db("writingDraft", "findMany").mockResolvedValue([]);
    vocabQueries();
    const s = await buildTutorSnapshot("u1");
    expect(s).toMatchObject({ firstName: null, readiness: null, recentAttempts: [] });
    expect(s.goal).toMatchObject({ level: null, examDate: null, daysLeft: null, phase: null, modulesToPass: "BOTH", targetBand: "PASS" });
    expect(loadReadinessEvidence).not.toHaveBeenCalled();
  });
});
