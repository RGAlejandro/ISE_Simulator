import { describe, expect, it } from "vitest";
import { balancedPick, countBy, spinPath } from "@/lib/writing-roulette";

const GENRES = ["article", "essay", "report", "review", "formal letter", "informal letter", "formal email", "informal email"];

describe("balancedPick", () => {
  it("favours the formats practised least", () => {
    // Regression: essays and articles kept coming up; now what they wrote a lot weighs less.
    const practised = { essay: 3, article: 3, report: 3, review: 3 };
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const wins = countBy(Array.from({ length: 4000 }, () => balancedPick(GENRES, practised, rng)));
    const fresh = ["formal letter", "informal letter", "formal email", "informal email"].reduce((n, g) => n + (wins[g] ?? 0), 0);
    // Fresh formats weigh 1, the practised ones 0.25: about 80 % of the picks.
    expect(fresh / 4000).toBeGreaterThan(0.75);
    expect(fresh / 4000).toBeLessThan(0.85);
    for (const g of GENRES) expect(wins[g]).toBeGreaterThan(0);
  });

  it("is a plain fair pick when nothing has been practised", () => {
    expect(balancedPick(["a", "b", "c", "d"], {}, () => 0)).toBe("a");
    expect(balancedPick(["a", "b", "c", "d"], {}, () => 0.3)).toBe("b");
    expect(balancedPick(["a", "b", "c", "d"], {}, () => 0.9999)).toBe("d");
    // Floating-point edge: r never quite reaches 0.
    expect(balancedPick(["a", "b"], { a: -5 }, () => 1)).toBe("b");
    expect(() => balancedPick([], {})).toThrow();
  });

  it("counts past practices", () => {
    expect(countBy(["essay", "report", "essay"])).toEqual({ essay: 2, report: 1 });
  });
});

describe("spinPath", () => {
  it("goes round at least the minimum and stops on the target", () => {
    const s = spinPath(8, 5, 2);
    expect(s.path.length).toBeGreaterThanOrEqual(18);
    expect(s.path.at(-1)).toBe(5);
    expect(s.path[0]).toBe(3);
    // Every tick moves to the next option.
    s.path.forEach((p, i) => i > 0 && expect(p).toBe((s.path[i - 1] + 1) % 8));
    expect(s.delays).toHaveLength(s.path.length);
  });

  it("slows down towards the end", () => {
    const { delays } = spinPath(20, 3, 0, { minSteps: 30, fast: 50, slow: 400 });
    expect(delays[0]).toBe(50);
    expect(delays.at(-1)).toBe(400);
    for (let i = 1; i < delays.length; i++) expect(delays[i]).toBeGreaterThanOrEqual(delays[i - 1]);
  });

  it("handles short lists, odd starts and bad input", () => {
    expect(spinPath(1, 0, 0).path.every((p) => p === 0)).toBe(true);
    expect(spinPath(3, 2, -1).path.at(-1)).toBe(2);
    expect(spinPath(4, 1, 1, { minSteps: 0 })).toEqual({ path: [1], delays: [420] });
    expect(spinPath(4, 2, 1, { minSteps: 1 })).toEqual({ path: [2], delays: [420] });
    expect(spinPath(0, 0, 0)).toEqual({ path: [], delays: [] });
    expect(spinPath(4, 9, 0)).toEqual({ path: [], delays: [] });
  });
});
