import { describe, expect, it } from "vitest";
import {
  HISTORY_PATH,
  activityBuckets,
  hasHistoryFilters,
  historyHref,
  mergeExams,
  onePerDay,
  pageOf,
  parseHistoryFilters,
  scoreStats,
  streakOf,
  unfinishedExams,
  type ExamRow,
  type HistoryFilters,
} from "@/lib/history";

const now = new Date("2026-12-01T15:00:00Z");
const daysAgo = (n: number, hour = 10) => new Date(Date.UTC(2026, 11, 1 - n, hour));
const counts = (...c: number[]) => c.map((count, i) => ({ date: `d${i}`, count }));

describe("activity", () => {
  it("counts sessions per day for the last 14 days, today last", () => {
    const b = activityBuckets([daysAgo(0), daysAgo(0, 23), daysAgo(1), daysAgo(13), daysAgo(14), daysAgo(-1)], now);
    expect(b).toHaveLength(14);
    expect(b[0].date).toBe("2026-11-18");
    expect(b[13]).toEqual({ date: "2026-12-01", count: 2 });
    expect(b[12].count).toBe(1);
    expect(b[0].count).toBe(1);
    // Older than the window or in the future: not counted.
    expect(b.reduce((a, x) => a + x.count, 0)).toBe(4);
  });

  it("takes a longer window when asked (the streak looks 60 days back)", () => {
    expect(activityBuckets([daysAgo(40)], now, 60).filter((x) => x.count)).toEqual([{ date: "2026-10-22", count: 1 }]);
  });

  it("keeps the streak alive until today is over", () => {
    expect(streakOf(counts(0, 1, 1, 2))).toBe(3);
    expect(streakOf(counts(1, 1, 1, 0))).toBe(3);
    expect(streakOf(counts(1, 0, 1, 1))).toBe(2);
    expect(streakOf(counts(1, 1, 0, 0))).toBe(0);
    expect(streakOf(counts(0, 0))).toBe(0);
    expect(streakOf([])).toBe(0);
  });

  it("counts a day of flashcard reviews once", () => {
    const days = onePerDay([daysAgo(0, 8), daysAgo(0, 9), daysAgo(2), daysAgo(0, 20)]);
    expect(days.map((d) => d.toISOString().slice(0, 10))).toEqual(["2026-12-01", "2026-11-29"]);
  });

  it("averages the scores and keeps the best", () => {
    expect(scoreStats([])).toEqual({ avg: null, best: null });
    expect(scoreStats([60, 70, 80])).toEqual({ avg: 70, best: 80 });
  });
});

describe("exam list", () => {
  const written = (id: string, at: Date, over = {}) => ({ id, level: "ISE_III", mode: "FULL", status: "EVALUATED", score: 70, createdAt: at, ...over });
  const oral = (id: string, at: Date, over = {}) => ({ id, level: "ISE_II", mode: "classic", status: "EVALUATED", overallScore: 55, createdAt: at, ...over });

  it("merges written and oral exams, newest first, flagging Reading and live sessions", () => {
    const rows = mergeExams(
      [written("w1", daysAgo(2)), written("r1", daysAgo(0), { mode: "READING" })],
      [oral("o1", daysAgo(1)), oral("l1", daysAgo(3), { mode: "live", overallScore: null })],
    );
    expect(rows.map((r) => r.id)).toEqual(["r1", "o1", "w1", "l1"]);
    expect(rows[0]).toMatchObject({ type: "written", reading: true, score: 70, createdAt: daysAgo(0).toISOString() });
    expect(rows[1]).toMatchObject({ type: "oral", live: false, score: 55 });
    expect(rows[3]).toMatchObject({ live: true, score: null });
  });

  it("offers in Today only the exams left halfway lately, at most two", () => {
    const row = (id: string, over: Partial<ExamRow>): ExamRow => ({ id, type: "written", level: "ISE_III", status: "IN_PROGRESS", score: null, createdAt: daysAgo(0).toISOString(), ...over });
    const rows = [
      row("a", {}), row("done", { status: "EVALUATED" }), row("live", { type: "oral", live: true }),
      row("old", { createdAt: daysAgo(3).toISOString() }), row("b", { createdAt: daysAgo(1).toISOString() }), row("c", {}),
    ];
    expect(unfinishedExams(rows, now).map((r) => r.id)).toEqual(["a", "b"]);
    expect(unfinishedExams(rows, now, 5).map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("reads the filters from the URL, ignoring anything unknown", () => {
    expect(parseHistoryFilters({})).toEqual({ type: "all", level: "all", status: "all", page: 1 });
    expect(parseHistoryFilters({ type: "reading", level: "ISE_II", status: "EVALUATED", page: "3" })).toEqual({ type: "reading", level: "ISE_II", status: "EVALUATED", page: 3 });
    expect(parseHistoryFilters({ type: "essay", level: "C1", status: "x", page: "-2" })).toEqual({ type: "all", level: "all", status: "all", page: 1 });
    expect(parseHistoryFilters({ type: ["oral", "written"], page: "abc" })).toMatchObject({ type: "oral", page: 1 });
  });

  it("builds the list's links: a new filter goes back to page 1", () => {
    const f: HistoryFilters = { type: "written", level: "ISE_III", status: "all", page: 3 };
    expect(historyHref(f, { status: "EVALUATED" })).toBe(`${HISTORY_PATH}?type=written&level=ISE_III&status=EVALUATED`);
    expect(historyHref(f, { page: 4 })).toBe(`${HISTORY_PATH}?type=written&level=ISE_III&page=4`);
    expect(historyHref(f, { type: "all", level: "all" })).toBe(HISTORY_PATH);
    expect(historyHref({ type: "all", level: "all", status: "all", page: 1 })).toBe(HISTORY_PATH);
    expect(hasHistoryFilters(f)).toBe(true);
    expect(hasHistoryFilters(parseHistoryFilters({ page: "2" }))).toBe(false);
  });

  it("pages the list and shows the last page when asked past the end", () => {
    const items = Array.from({ length: 45 }, (_, i) => i);
    expect(pageOf(items, 1)).toMatchObject({ page: 1, totalPages: 3, total: 45, from: 1, to: 20 });
    expect(pageOf(items, 3).items).toEqual([40, 41, 42, 43, 44]);
    expect(pageOf(items, 9)).toMatchObject({ page: 3, from: 41, to: 45 });
    expect(pageOf(items, 0).page).toBe(1);
    expect(pageOf([], 2)).toEqual({ items: [], page: 1, totalPages: 1, total: 0, from: 0, to: 0 });
  });
});
