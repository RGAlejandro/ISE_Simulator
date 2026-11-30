import { describe, expect, it } from "vitest";
import {
  EXTRA_NEW, categoryForRound, cefrForExamLevel, cleanGeneratedCards, interleave, pickRandom, reviewOutcome,
} from "@/lib/review-rounds";

const NOW = new Date("2026-11-29T18:00:00");
const TOMORROW = new Date("2026-11-30T00:00:00");
const IN_3_DAYS = new Date("2026-12-02T00:00:00");

describe("reviewOutcome", () => {
  it("doesn't promote a word practised before it's due", () => {
    // Regression guard: endless extra rounds must not push words to "learned" in one evening.
    expect(reviewOutcome({ srsBox: 2, dueAt: IN_3_DAYS }, true, NOW)).toEqual({ box: 2, dueAt: IN_3_DAYS, early: true });
  });

  it("still sends a missed word back to box 1, even early", () => {
    const out = reviewOutcome({ srsBox: 3, dueAt: IN_3_DAYS }, false, NOW);
    expect(out).toMatchObject({ box: 1, early: true });
    expect(out.dueAt).toEqual(TOMORROW);
  });

  it("works as a normal review for due and new words", () => {
    expect(reviewOutcome({ srsBox: 2, dueAt: new Date("2026-11-29T00:00:00") }, true, NOW)).toMatchObject({ box: 3, early: false });
    const fresh = reviewOutcome({ srsBox: 0, dueAt: IN_3_DAYS }, true, NOW);
    expect(fresh).toEqual({ box: 1, dueAt: TOMORROW, early: false });
  });
});

describe("pickRandom", () => {
  it("picks up to n distinct items", () => {
    let seed = 3;
    const rng = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const items = Array.from({ length: 30 }, (_, i) => i);
    const picked = pickRandom(items, 5, rng);
    expect(picked).toHaveLength(5);
    expect(new Set(picked).size).toBe(5);
    picked.forEach((p) => expect(items).toContain(p));
    expect(items).toHaveLength(30); // the input is left alone
  });

  it("copes with short lists, n ≤ 0 and an rng returning 1", () => {
    expect(pickRandom(["a", "b"], 5).sort()).toEqual(["a", "b"]);
    expect(pickRandom(["a", "b"], 0)).toEqual([]);
    expect(pickRandom(["a", "b"], -2)).toEqual([]);
    expect(pickRandom(["a", "b", "c"], 1, () => 1)).toEqual(["c"]);
  });
});

describe("interleave", () => {
  it("alternates known and new words, starting with a known one", () => {
    expect(interleave(["k1", "k2"], ["n1", "n2", "n3"])).toEqual(["k1", "n1", "k2", "n2", "n3"]);
    expect(interleave(["k1", "k2", "k3"], ["n1"])).toEqual(["k1", "n1", "k2", "k3"]);
    expect(interleave([], ["n1", "n2"])).toEqual(["n1", "n2"]);
    expect(interleave([], [])).toEqual([]);
  });
});

describe("categoryForRound", () => {
  it("varies the kind of new words from round to round", () => {
    expect([0, 1, 2, 3, 4].map(categoryForRound)).toEqual(["words", "phrasal_verbs", "words", "idioms", "words"]);
    expect(categoryForRound(-1)).toBe("words");
    expect(categoryForRound(1.5)).toBe("words");
  });
});

describe("cefrForExamLevel", () => {
  it("maps the ISE level to its CEFR band", () => {
    expect(cefrForExamLevel("ISE_III")).toBe("C1");
    expect(cefrForExamLevel("ISE_FOUNDATION")).toBe("A2");
    expect(cefrForExamLevel(null)).toBe("B2");
    expect(cefrForExamLevel("NOPE")).toBe("B2");
  });
});

describe("cleanGeneratedCards", () => {
  const card = (english: string, extra: Record<string, unknown> = {}) => ({
    english, translation: "t", example: `An example with ${english}.`, partOfSpeech: "noun", ...extra,
  });

  it("keeps valid cards and drops words already saved or repeated", () => {
    const raw = { cards: [card("Paramount"), card("contentious"), card("CONTENTIOUS"), card("intrinsic")] };
    const out = cleanGeneratedCards(raw, ["paramount "], 5);
    expect(out.map((c) => c.english)).toEqual(["contentious", "intrinsic"]);
    expect(out[0]).toEqual({ english: "contentious", translation: "t", example: "An example with contentious.", partOfSpeech: "noun" });
  });

  it("drops malformed items and caps the count", () => {
    const raw = {
      cards: [
        null, "word", card(""), card("x", { translation: " " }), card("y", { example: 3 }), card("a".repeat(61)),
        card("one", { partOfSpeech: "" }), card("two"), card("three"), card("four"), card("five"), card("six"),
      ],
    };
    const out = cleanGeneratedCards(raw, []);
    expect(out).toHaveLength(EXTRA_NEW);
    expect(out[0]).toMatchObject({ english: "one", partOfSpeech: null });
    expect(cleanGeneratedCards(raw, [], 2)).toHaveLength(2);
  });

  it("returns nothing for an answer without cards", () => {
    expect(cleanGeneratedCards(null, [])).toEqual([]);
    expect(cleanGeneratedCards({ cards: "nope" }, [])).toEqual([]);
    expect(cleanGeneratedCards({}, [])).toEqual([]);
  });
});
