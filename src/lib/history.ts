/**
 * My progress › History: pure helpers for the activity strip (practice
 * sessions per day), the streak, the score stats and the exam list's filters
 * and pages.
 */

import type { ExamLevel } from "@/types";

/** Days in the activity strip. */
export const ACTIVITY_DAYS = 14;
/** How far back the streak is counted. */
export const STREAK_DAYS = 60;
export const HISTORY_PAGE_SIZE = 20;
/** An unfinished exam is offered in "Today" for this long after it was started. */
export const UNFINISHED_DAYS = 2;
const DAY_MS = 86_400_000;

export interface ActivityBucket {
  /** UTC calendar day, YYYY-MM-DD. */
  date: string;
  count: number;
}

export const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Practice sessions per day over the last `days` days, oldest first, today included. */
export function activityBuckets(events: readonly Date[], now = new Date(), days = ACTIVITY_DAYS): ActivityBucket[] {
  const buckets: ActivityBucket[] = [];
  for (let i = days - 1; i >= 0; i--) buckets.push({ date: dayKey(new Date(now.getTime() - i * DAY_MS)), count: 0 });
  const index = new Map(buckets.map((b, i) => [b.date, i]));
  for (const e of events) {
    const i = index.get(dayKey(e));
    if (i !== undefined) buckets[i].count++;
  }
  return buckets;
}

/** Days in a row with practice up to today. Today not practised yet doesn't break it: the day isn't over. */
export function streakOf(buckets: readonly ActivityBucket[]): number {
  let i = buckets.length - 1;
  if (i >= 0 && buckets[i].count === 0) i--;
  let n = 0;
  for (; i >= 0 && buckets[i].count > 0; i--) n++;
  return n;
}

/** One date per calendar day: many flashcard reviews on the same day are one session. */
export function onePerDay(dates: readonly Date[]): Date[] {
  const days = new Map<string, Date>();
  for (const d of dates) if (!days.has(dayKey(d))) days.set(dayKey(d), d);
  return [...days.values()];
}

export function scoreStats(scores: readonly number[]): { avg: number | null; best: number | null } {
  if (scores.length === 0) return { avg: null, best: null };
  return { avg: scores.reduce((a, b) => a + b, 0) / scores.length, best: Math.max(...scores) };
}

// ─── Exam list ───────────────────────────────────────────────────────────────

export interface ExamRow {
  id: string;
  type: "written" | "oral";
  /** Practice → Reading (Tasks 1 and 2 only). */
  reading?: boolean;
  /** Oral with the live examiner: a real-time session that can't be resumed. */
  live?: boolean;
  level: string;
  status: string;
  score: number | null;
  createdAt: string;
}

/** Written and oral exams in one list, newest first. */
export function mergeExams(
  written: readonly { id: string; level: string; mode?: string; status: string; score: number | null; createdAt: Date }[],
  oral: readonly { id: string; level: string; mode?: string; status: string; overallScore: number | null; createdAt: Date }[],
): ExamRow[] {
  return [
    ...written.map((e) => ({
      id: e.id, type: "written" as const, reading: e.mode === "READING", level: e.level, status: e.status,
      score: e.score, createdAt: e.createdAt.toISOString(),
    })),
    ...oral.map((e) => ({
      id: e.id, type: "oral" as const, live: e.mode === "live", level: e.level, status: e.status,
      score: e.overallScore, createdAt: e.createdAt.toISOString(),
    })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Exams started in the last days and left halfway, to offer in "Today" (live sessions can't be resumed). */
export function unfinishedExams(rows: readonly ExamRow[], now = new Date(), max = 2): ExamRow[] {
  const since = now.getTime() - UNFINISHED_DAYS * DAY_MS;
  return rows.filter((e) => e.status === "IN_PROGRESS" && !e.live && Date.parse(e.createdAt) >= since).slice(0, max);
}

export const HISTORY_TYPES = ["all", "written", "reading", "oral"] as const;
export const HISTORY_LEVELS = ["all", "ISE_FOUNDATION", "ISE_I", "ISE_II", "ISE_III", "ISE_IV"] as const;
export const HISTORY_STATUSES = ["all", "IN_PROGRESS", "COMPLETED", "EVALUATED"] as const;

export type HistoryType = (typeof HISTORY_TYPES)[number];
export type HistoryLevel = "all" | ExamLevel;
export type HistoryStatus = (typeof HISTORY_STATUSES)[number];

export interface HistoryFilters {
  type: HistoryType;
  level: HistoryLevel;
  status: HistoryStatus;
  page: number;
}

export const HISTORY_PATH = "/readiness/history";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const pick = <T extends string>(allowed: readonly T[], v: string | undefined): T =>
  (allowed as readonly string[]).includes(v ?? "") ? (v as T) : allowed[0];

/** Filters from the query string; anything unknown falls back to "all" and page 1. */
export function parseHistoryFilters(params: Record<string, string | string[] | undefined>): HistoryFilters {
  const page = parseInt(one(params.page) ?? "1", 10);
  return {
    type: pick(HISTORY_TYPES, one(params.type)),
    level: pick(HISTORY_LEVELS, one(params.level)),
    status: pick(HISTORY_STATUSES, one(params.status)),
    page: Number.isFinite(page) && page > 1 ? page : 1,
  };
}

export const hasHistoryFilters = (f: HistoryFilters) => f.type !== "all" || f.level !== "all" || f.status !== "all";

/** The list's URL with `patch` applied. Changing a filter goes back to page 1. */
export function historyHref(f: HistoryFilters, patch: Partial<HistoryFilters> = {}): string {
  const next = { ...f, ...patch, page: "page" in patch ? patch.page ?? 1 : 1 };
  const q = new URLSearchParams();
  for (const k of ["type", "level", "status"] as const) if (next[k] !== "all") q.set(k, next[k]);
  if (next.page > 1) q.set("page", String(next.page));
  const s = q.toString();
  return s ? `${HISTORY_PATH}?${s}` : HISTORY_PATH;
}

export interface Paged<T> {
  items: T[];
  page: number;
  totalPages: number;
  total: number;
  /** 1-based positions of the first and last item shown (0 when empty). */
  from: number;
  to: number;
}

/** One page of `items`; a page past the end shows the last one. */
export function pageOf<T>(items: readonly T[], page: number, size = HISTORY_PAGE_SIZE): Paged<T> {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const p = Math.min(Math.max(1, page), totalPages);
  const start = (p - 1) * size;
  const slice = items.slice(start, start + size);
  return { items: slice, page: p, totalPages, total: items.length, from: slice.length ? start + 1 : 0, to: start + slice.length };
}
