import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/dashboard" }));

const { DashboardClient } = await import("@/app/(app)/dashboard/dashboard-client");
const { HistoryClient } = await import("@/app/(app)/readiness/history/history-client");
const { LanguageProvider } = await import("@/components/i18n/language-provider");
const { computeReadiness } = await import("@/lib/readiness");
const { activityBuckets, pageOf, parseHistoryFilters } = await import("@/lib/history");

type DashboardProps = Parameters<typeof DashboardClient>[0];
type PlanData = DashboardProps["examPlan"];

const now = new Date();
const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const report = computeReadiness(
  [
    { skill: "writing", value: 45, weight: 1, at: now, source: "writingLab" },
    { skill: "reading", value: 75, weight: 1, at: now, source: "mockReading" },
  ],
  [],
  { now, modules: "READING_WRITING" },
);
const stats = { avgScore: 62, bestScore: 78, streak: 4, activity14: activityBuckets([now], now), last7Count: 1, evaluatedCount: 2 };
const exam = (id: string, over = {}) => ({ id, type: "written" as const, level: "ISE_III", status: "EVALUATED", score: 70, createdAt: now.toISOString(), ...over });

function plan(daysLeft: number, sprint: NonNullable<PlanData["plan"]>["sprint"]): PlanData {
  return {
    goal: { examDate: iso(new Date(now.getTime() + daysLeft * DAY)), examLevel: "ISE_III" },
    focus: { examModules: "READING_WRITING", targetBand: "PASS", examLevel: "ISE_III" },
    levels: [{ value: "ISE_III", label: "ISE III (C1)" }],
    plan: {
      daysLeft, phase: daysLeft <= 3 ? "taper" : "simulate",
      targets: [{ key: "writing", done: 1, target: 2, href: "/writing" }],
      dueToday: 4, reviewedToday: false, wroteToday: null,
      suggestion: { taskType: "EXTENDED_WRITING", genre: "essay" },
      writingScores: [], genresCovered: 1, genresTotal: 6,
      sprint,
    },
  };
}
const lastWeek = {
  stage: "rehearsal" as const,
  items: [
    { task: "mock" as const, block: "rehearsal" as const, done: true, href: "/practice?start=written" },
    { task: "writing" as const, block: "rehearsal" as const, done: false, href: "/writing?level=ISE_III" },
    { task: "mistakes" as const, block: "eve" as const, done: false, href: "/quiz" },
    { task: "vocabulary" as const, block: "eve" as const, done: false, href: "/vocabulary/review" },
  ],
};

function props(over: Partial<DashboardProps> = {}): DashboardProps {
  return {
    user: { name: "Ana", email: "ana@example.com", plan: "PRO" },
    isPro: true,
    recentExams: [exam("w1"), exam("o1", { type: "oral", score: 55 })],
    unfinished: [],
    totalExams: 7,
    levels: [],
    stats,
    examPlan: plan(10, null),
    firstStep: { skill: "writing", href: "/writing", selfRated: false },
    readiness: { report, levelLabel: "ISE III (C1)" },
    assignments: [],
    ...over,
  };
}
const render = (p: DashboardProps) => renderToStaticMarkup(h(LanguageProvider, null, h(DashboardClient, p)));
const profile = { userId: "u1", meta: "PRO", writings: [], lists: [] };

describe("learner dashboard", () => {
  it("answers what to do today: the chance in one line, no stats or exam list", () => {
    const html = render(props());
    expect(html).toContain("See why");
    expect(html).toContain("Priority: Writing");
    expect(html).toContain('href="/readiness"');
    // The detail lives in My progress.
    expect(html).not.toContain("Your activity");
    expect(html).not.toContain("Recent exams");
    expect(html).not.toContain('role="meter"');
    expect(html).toContain('href="/readiness/history"');
    expect(html).toContain("Activity, scores and all your exams (7)");
  });

  it("keeps the weekly targets and the plan banner until the last week", () => {
    const html = render(props());
    expect(html).toContain("This week");
    expect(html).toContain('href="/exam-plan"');
    expect(html).not.toContain("Full plan and cheat sheet");
  });

  it("shows one plan in the last week: the exam plan's checklist, and Today follows it", () => {
    const html = render(props({ examPlan: plan(5, lastWeek) }));
    expect(html).not.toContain("This week");
    expect(html).toContain("Full plan and cheat sheet");
    expect(html).toContain("1 of 4 done");
    // Today: the reviews due, then the first rehearsal task not done yet (the mock is done).
    const today = html.slice(html.indexOf("Today"), html.indexOf("Exam plan"));
    expect(today).toContain('href="/writing?level=ISE_III"');
    expect(today).not.toContain("type=EXTENDED_WRITING");
  });

  it("on the eve, Today is only the light review", () => {
    const eve = { ...lastWeek, stage: "eve" as const };
    const html = render(props({ examPlan: plan(1, eve) }));
    const today = html.slice(html.indexOf("Today"), html.indexOf("Exam plan"));
    expect(today).toContain('href="/quiz"');
    expect(today).not.toContain('href="/writing');
  });

  it("offers to finish an exam left halfway", () => {
    const html = render(props({ unfinished: [exam("w9", { status: "IN_PROGRESS", reading: true })] }));
    expect(html).toContain('href="/exam/written/w9"');
    expect(html).toContain("Finish your Reading");
  });

  it("guides a new learner instead of showing an empty chance", () => {
    const empty = computeReadiness([], [], { now });
    const html = render(props({ readiness: { report: empty, levelLabel: "ISE III (C1)" }, totalExams: 0, stats: { ...stats, activity14: activityBuckets([], now) } }));
    expect(html).not.toContain("See why");
    expect(html).not.toContain('href="/readiness/history"');
  });
});

describe("admin's learner profile", () => {
  it("keeps the full picture: readiness, activity and recent exams, read-only", () => {
    const html = render(props({ profile, unfinished: [exam("w9", { status: "IN_PROGRESS" })] }));
    expect(html).toContain('role="meter"');
    expect(html).toContain("Your activity");
    expect(html).toContain("Recent exams");
    expect(html).not.toContain("See why");
    expect(html).not.toContain('href="/exam/written/w9"');
  });
});

describe("My progress › History", () => {
  type HistoryProps = Parameters<typeof HistoryClient>[0];
  const rows = Array.from({ length: 3 }, (_, i) => exam(`w${i}`));
  const renderHistory = (over: Partial<HistoryProps> = {}) => renderToStaticMarkup(h(LanguageProvider, null, h(HistoryClient, {
    stats: { ...stats, totalExams: 42 },
    exams: { ...pageOf(rows, 1), totalPages: 3, total: 42, from: 1, to: 20, all: 42 },
    filters: parseHistoryFilters({ type: "written" }),
    isPro: true,
    ...over,
  })));

  it("shows the activity, the filters and every exam with paging", () => {
    const html = renderHistory();
    expect(html).toContain('aria-current="page"');
    expect(html).toContain("Your activity");
    expect(html).toContain("42 in total");
    expect(html).toContain('href="/readiness/history?type=oral"');
    expect(html).toMatch(/aria-current="true"[^>]*>Written</);
    expect(html).toContain("Clear filters");
    expect(html).toContain('href="/results/w0"');
    expect(html).toContain("1–20 of 42");
    expect(html).toContain('href="/readiness/history?type=written&amp;page=2"');
  });

  it("says when nothing matches, and invites a new learner to practise", () => {
    const none = { ...pageOf([], 1), all: 5 };
    expect(renderHistory({ exams: none })).toContain("No exams match these filters.");
    const fresh = renderHistory({
      exams: { ...pageOf([], 1), all: 0 },
      stats: { ...stats, streak: 0, totalExams: 0, activity14: activityBuckets([], now) },
      filters: parseHistoryFilters({}),
    });
    expect(fresh).toContain("No history yet");
    expect(fresh).toContain('href="/practice"');
  });
});
