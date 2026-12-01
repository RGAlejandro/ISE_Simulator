import { describe, expect, it } from "vitest";
import { navItems, sprintNavDays } from "@/lib/nav";

const keys = (items: { key: string }[]) => items.map((i) => i.key);
const NOW = new Date(2026, 10, 30, 10); // 30 Nov 2026, local

describe("navItems", () => {
  it("shows visitors the public sections only", () => {
    const { primary, more } = navItems({ signedIn: false, isAdmin: true, hasTeams: true, sprintDays: 2 });
    expect(keys(primary)).toEqual(["features", "howItWorks", "pricing", "tips"]);
    expect(more).toEqual([]);
  });

  it("gives a learner without a class or a near exam the four sections and the guide", () => {
    const { primary, more } = navItems({ signedIn: true, sprintDays: null, pathname: "/dashboard" });
    expect(keys(primary)).toEqual(["dashboard", "practice", "progress", "tutor"]);
    expect(keys(more)).toEqual(["tips"]);
    expect(primary.find((i) => i.key === "progress")?.href).toBe("/readiness");
  });

  it("never lists pricing for signed-in learners (the plan badge links to it)", () => {
    const { primary, more } = navItems({ signedIn: true, isAdmin: true, hasTeams: true, sprintDays: 0 });
    expect(keys([...primary, ...more])).not.toContain("pricing");
  });

  it("adds the exam plan to the main row in the last two weeks", () => {
    expect(keys(navItems({ signedIn: true, sprintDays: 3 }).primary)).toContain("sprint");
    expect(keys(navItems({ signedIn: true, sprintDays: 0 }).primary).at(-1)).toBe("sprint");
  });

  it("keeps the exam plan listed while it's open, even out of the window", () => {
    expect(keys(navItems({ signedIn: true, sprintDays: null, pathname: "/exam-plan" }).primary)).toContain("sprint");
    expect(keys(navItems({ signedIn: true, sprintDays: null, pathname: "/exam-planner" }).primary)).not.toContain("sprint");
  });

  it("lists Teams only for members, or on a Teams page", () => {
    expect(keys(navItems({ signedIn: true, hasTeams: true }).more)).toEqual(["tips", "teams"]);
    expect(keys(navItems({ signedIn: true, pathname: "/teams/abc123" }).more)).toEqual(["tips", "teams"]);
    expect(keys(navItems({ signedIn: true, pathname: "/teamsx" }).more)).toEqual(["tips"]);
  });

  it("puts Admin last in More, for admins only", () => {
    expect(keys(navItems({ signedIn: true, isAdmin: true, hasTeams: true }).more)).toEqual(["tips", "teams", "admin"]);
    expect(keys(navItems({ signedIn: true, isAdmin: false }).more)).not.toContain("admin");
  });
});

describe("sprintNavDays", () => {
  const exam = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

  it("is null without an exam date", () => {
    expect(sprintNavDays(null, NOW)).toBeNull();
    expect(sprintNavDays(undefined, NOW)).toBeNull();
  });

  it("counts the days in the last two weeks, the exam day included", () => {
    expect(sprintNavDays(exam(2026, 11, 2), NOW)).toBe(2);
    expect(sprintNavDays(exam(2026, 10, 30), NOW)).toBe(0);
    expect(sprintNavDays(exam(2026, 11, 14), NOW)).toBe(14);
  });

  it("is null further out and once the exam has passed", () => {
    expect(sprintNavDays(exam(2026, 11, 15), NOW)).toBeNull();
    expect(sprintNavDays(exam(2026, 10, 29), NOW)).toBeNull();
  });
});
