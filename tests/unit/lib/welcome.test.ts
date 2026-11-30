import { describe, expect, it } from "vitest";
import { diagnosticHref, firstStep, parseSelfAssessment, startingOrder } from "@/lib/welcome";

describe("welcome self-assessment", () => {
  it("accepts only known skills rated 1–3", () => {
    expect(parseSelfAssessment({ writing: 1, reading: 3 })).toEqual({ writing: 1, reading: 3 });
    expect(parseSelfAssessment({})).toEqual({});
    expect(parseSelfAssessment(null)).toBeNull();
    expect(parseSelfAssessment("writing")).toBeNull();
    expect(parseSelfAssessment([1, 2])).toBeNull();
    expect(parseSelfAssessment({ cooking: 2 })).toBeNull();
    expect(parseSelfAssessment({ writing: 4 })).toBeNull();
    expect(parseSelfAssessment({ writing: "1" })).toBeNull();
  });
});

describe("welcome starting point", () => {
  it("orders the goal's skills weakest first, unrated counting as so-so", () => {
    expect(startingOrder("BOTH", null)).toEqual(["writing", "speaking", "reading", "listening"]);
    expect(startingOrder("BOTH", { listening: 1, writing: 3 })).toEqual(["listening", "speaking", "reading", "writing"]);
    // A module already passed is left out.
    expect(startingOrder("READING_WRITING", { speaking: 1 })).toEqual(["writing", "reading"]);
    expect(startingOrder("SPEAKING_LISTENING", { listening: 1 })).toEqual(["listening", "speaking"]);
  });

  it("links to a first marked exercise at the learner's level", () => {
    expect(diagnosticHref("reading", "ISE_II")).toBe("/practice?start=reading");
    expect(diagnosticHref("listening", null)).toBe("/practice?start=listening");
    expect(diagnosticHref("writing", "ISE_III")).toBe("/writing?level=ISE_III");
    expect(diagnosticHref("writing", null)).toBe("/writing");
    expect(diagnosticHref("speaking", "ISE_I")).toBe("/exam/oral/setup?mode=live&level=ISE_I");
    expect(diagnosticHref("speaking", null)).toBe("/exam/oral/setup?mode=live");
  });

  it("says when the first step comes from the learner's own rating", () => {
    expect(firstStep("BOTH", "ISE_III", { reading: 1, writing: 3 })).toEqual({ skill: "reading", href: "/practice?start=reading", selfRated: true });
    // No ratings, or all equal: the default order, not "you marked it as weakest".
    expect(firstStep("BOTH", "ISE_III", null)).toEqual({ skill: "writing", href: "/writing?level=ISE_III", selfRated: false });
    expect(firstStep("READING_WRITING", null, { reading: 2, writing: 2 })).toMatchObject({ skill: "writing", selfRated: false });
    // Rated weakest against unrated skills (which count as 2) still counts as self-rated.
    // Regression: it used to count unrated skills as 0 here (but as 2 when ordering), so this said "default".
    expect(firstStep("BOTH", null, { speaking: 1 })).toMatchObject({ skill: "speaking", selfRated: true });
    expect(firstStep("BOTH", null, { writing: 3 })).toMatchObject({ skill: "speaking", selfRated: false });
  });
});
