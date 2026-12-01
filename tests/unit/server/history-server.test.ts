import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/prisma")).prismaMock }));

import { db, resetDb } from "../helpers/prisma";
import { loadActivityStats, loadExamHistory, loadRecentExams } from "@/lib/history-server";
import { parseHistoryFilters } from "@/lib/history";

const now = new Date("2026-12-01T15:00:00Z");
const daysAgo = (n: number, hour = 10) => new Date(Date.UTC(2026, 11, 1 - n, hour));
const at = (...days: number[]) => days.map((n) => ({ createdAt: daysAgo(n) }));

const written = (id: string, n: number, over = {}) => ({ id, level: "ISE_III", mode: "FULL", status: "EVALUATED", score: 70, createdAt: daysAgo(n), ...over });
const oral = (id: string, n: number, over = {}) => ({ id, level: "ISE_III", mode: "classic", status: "EVALUATED", overallScore: 50, createdAt: daysAgo(n), ...over });

beforeEach(() => {
  resetDb();
  vi.clearAllMocks();
});

describe("activity stats", () => {
  function activity() {
    // The same tables answer the activity (createdAt) and the scores (score / overallScore).
    db("writtenExam", "findMany").mockImplementation(({ select }) => (select.createdAt ? at(0) : [{ score: 80 }, { score: 60 }]));
    db("oralExam", "findMany").mockImplementation(({ select }) => (select.createdAt ? at(5) : [{ overallScore: 40 }]));
    db("writingDraft", "findMany").mockResolvedValue(at(1, 1));
    db("listeningSession", "findMany").mockResolvedValue(at(2));
    db("readingSession", "findMany").mockResolvedValue([]);
    db("translationSession", "findMany").mockResolvedValue(at(20));
    db("grammarSession", "findMany").mockResolvedValue([]);
    // Thirty reviews over two days: two sessions.
    db("reviewLog", "findMany").mockResolvedValue([...Array(20).fill({ createdAt: daysAgo(3, 9) }), ...Array(10).fill({ createdAt: daysAgo(3, 21) }), { createdAt: daysAgo(4) }]);
    db("writtenExam", "count").mockResolvedValue(4);
    db("oralExam", "count").mockResolvedValue(2);
  }

  it("counts every kind of practice, a review day once, and keeps the exams' scores", async () => {
    activity();
    const s = await loadActivityStats("u1", now);
    // Today, yesterday (2 drafts), 2, 3 and 4 days ago (reviews), 5 days ago: six days in a row.
    expect(s.streak).toBe(6);
    expect(s.activity14).toHaveLength(14);
    expect(s.activity14.at(-1)).toEqual({ date: "2026-12-01", count: 1 });
    expect(s.activity14.at(-2)!.count).toBe(2);
    expect(s.last7Count).toBe(1 + 2 + 1 + 1 + 1 + 1);
    expect(s).toMatchObject({ avgScore: 60, bestScore: 80, evaluatedCount: 3, totalExams: 6 });
  });

  it("leaves removed exams out and looks 60 days back for the streak", async () => {
    activity();
    await loadActivityStats("u1", now);
    const since = new Date(now.getTime() - 60 * 86_400_000);
    expect(db("writtenExam", "findMany")).toHaveBeenCalledWith({ where: { userId: "u1", createdAt: { gte: since }, hiddenAt: null }, select: { createdAt: true } });
    expect(db("writingDraft", "findMany")).toHaveBeenCalledWith({ where: { createdAt: { gte: since }, practice: { userId: "u1" } }, select: { createdAt: true } });
    expect(db("oralExam", "count")).toHaveBeenCalledWith({ where: { userId: "u1", hiddenAt: null } });
    expect(db("writtenExam", "findMany")).toHaveBeenCalledWith({ where: { userId: "u1", hiddenAt: null, score: { not: null } }, select: { score: true } });
  });

  it("is all zeros for a learner with nothing yet", async () => {
    for (const m of ["writtenExam", "oralExam", "writingDraft", "listeningSession", "readingSession", "translationSession", "grammarSession", "reviewLog"]) {
      db(m, "findMany").mockResolvedValue([]);
    }
    db("writtenExam", "count").mockResolvedValue(0);
    db("oralExam", "count").mockResolvedValue(0);
    expect(await loadActivityStats("u1", now)).toMatchObject({ avgScore: null, bestScore: null, streak: 0, last7Count: 0, evaluatedCount: 0, totalExams: 0 });
  });
});

describe("exam lists", () => {
  it("returns the newest exams of both kinds", async () => {
    db("writtenExam", "findMany").mockResolvedValue([written("w1", 0), written("w2", 3)]);
    db("oralExam", "findMany").mockResolvedValue([oral("o1", 1), oral("o2", 2)]);
    const rows = await loadRecentExams("u1", 3);
    expect(rows.map((r) => r.id)).toEqual(["w1", "o1", "o2"]);
    expect(db("writtenExam", "findMany")).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1", hiddenAt: null }, take: 3 }));
  });

  it("filters by kind, level and status, then pages the merged list", async () => {
    db("writtenExam", "findMany").mockResolvedValue(Array.from({ length: 25 }, (_, i) => written(`w${i}`, i)));
    db("oralExam", "findMany").mockResolvedValue([oral("o1", 0, { createdAt: new Date(now) })]);
    db("writtenExam", "count").mockResolvedValue(30);
    db("oralExam", "count").mockResolvedValue(3);

    const all = await loadExamHistory("u1", parseHistoryFilters({ page: "2", level: "ISE_III", status: "EVALUATED" }));
    expect(all).toMatchObject({ page: 2, totalPages: 2, total: 26, from: 21, to: 26, all: 33 });
    expect(all.items[0].id).toBe("w19");
    const where = { userId: "u1", hiddenAt: null, level: "ISE_III", status: "EVALUATED" };
    expect(db("writtenExam", "findMany")).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(db("oralExam", "findMany")).toHaveBeenCalledWith(expect.objectContaining({ where }));
  });

  it("asks only the table the chosen kind lives in", async () => {
    db("writtenExam", "findMany").mockResolvedValue([]);
    db("oralExam", "findMany").mockResolvedValue([]);
    db("writtenExam", "count").mockResolvedValue(0);
    db("oralExam", "count").mockResolvedValue(0);

    await loadExamHistory("u1", parseHistoryFilters({ type: "reading" }));
    expect(db("writtenExam", "findMany")).toHaveBeenLastCalledWith(expect.objectContaining({ where: { userId: "u1", hiddenAt: null, mode: "READING" } }));
    expect(db("oralExam", "findMany")).not.toHaveBeenCalled();

    await loadExamHistory("u1", parseHistoryFilters({ type: "written" }));
    expect(db("writtenExam", "findMany")).toHaveBeenLastCalledWith(expect.objectContaining({ where: { userId: "u1", hiddenAt: null, mode: "FULL" } }));

    db("writtenExam", "findMany").mockClear();
    const oralOnly = await loadExamHistory("u1", parseHistoryFilters({ type: "oral" }));
    expect(db("writtenExam", "findMany")).not.toHaveBeenCalled();
    expect(oralOnly).toMatchObject({ items: [], total: 0, all: 0 });
  });
});
