import { describe, expect, it } from "vitest";
import { MAX_STUDY_LISTS, UNFILED, deckTitle, parseListIds, studyHref } from "@/lib/vocab-study";

const A = "clx1aaaaaaaaaaaa";
const B = "clx2bbbbbbbbbbbb";

describe("parseListIds", () => {
  it("keeps valid ids once, in order, and the unfiled words", () => {
    expect(parseListIds(`${A}, ${B},${A},unfiled`)).toEqual([A, B, UNFILED]);
    expect(parseListIds([A, `${B},unfiled`])).toEqual([A, B, UNFILED]);
  });

  it("drops anything that isn't an id", () => {
    expect(parseListIds("x,../etc,<script>,  ,")).toEqual([]);
    expect(parseListIds(undefined)).toEqual([]);
    expect(parseListIds("")).toEqual([]);
  });

  it("caps how many lists one session mixes", () => {
    const many = Array.from({ length: 30 }, (_, i) => `list${String(i).padStart(6, "0")}`).join(",");
    expect(parseListIds(many)).toHaveLength(MAX_STUDY_LISTS);
  });
});

describe("studyHref", () => {
  it("sends one list to its own page and several to the mixed one", () => {
    expect(studyHref([A])).toBe(`/vocabulary/study/${A}`);
    expect(studyHref([A, A])).toBe(`/vocabulary/study/${A}`);
    expect(studyHref([A, B])).toBe(`/vocabulary/study?lists=${A},${B}`);
    // The unfiled words have no page of their own.
    expect(studyHref([UNFILED])).toBe("/vocabulary/study?lists=unfiled");
  });
});

describe("deckTitle", () => {
  it("joins a few names and summarises many", () => {
    expect(deckTitle(["Environment"])).toBe("Environment");
    expect(deckTitle(["Environment", "Lifestyles", "Work"])).toBe("Environment · Lifestyles · Work");
    expect(deckTitle(["A", "B", "C", "D", "E"])).toBe("A · B · +3");
    expect(deckTitle([])).toBe("");
  });
});
