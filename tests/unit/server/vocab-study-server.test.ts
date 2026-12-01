import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/prisma")).prismaMock }));

import { db, resetDb } from "../helpers/prisma";
import { loadStudyDeck } from "@/lib/vocab-study-server";

const word = (id: string, listId: string | null) => ({
  id, english: `w-${id}`, spanish: `t-${id}`, example: "e", partOfSpeech: id === "w2" ? null : "noun", level: "C1", listId,
});

beforeEach(() => {
  resetDb();
});

describe("loadStudyDeck", () => {
  it("mixes the words of several of the learner's lists, in the order picked", async () => {
    db("vocabularyList", "findMany").mockResolvedValue([
      { id: "listB", name: "Work", emoji: "💼" },
      { id: "listA", name: "Environment", emoji: "🌍" },
    ]);
    db("savedWord", "findMany")
      .mockResolvedValueOnce([word("w1", "listA"), word("w2", "listB")])
      .mockResolvedValueOnce([{ english: "other", spanish: "otra", partOfSpeech: null }]);

    const deck = await loadStudyDeck("u1", ["listA", "listB", "nope"]);
    expect(deck?.lists).toEqual([{ name: "Environment", emoji: "🌍" }, { name: "Work", emoji: "💼" }]);
    expect(deck?.cards.map((c) => c.id)).toEqual(["w1", "w2"]);
    expect(deck?.cards[1]).toMatchObject({ english: "w-w2", translation: "t-w2", partOfSpeech: "word", level: "C1" });
    expect(deck?.extraWords).toEqual([{ english: "other", translation: "otra", partOfSpeech: "word" }]);

    // Only the learner's own lists are read.
    expect(db("vocabularyList", "findMany").mock.calls[0][0].where).toEqual({ userId: "u1", id: { in: ["listA", "listB", "nope"] } });
    const [deckQuery, othersQuery] = db("savedWord", "findMany").mock.calls.map((c) => c[0]);
    expect(deckQuery.where).toEqual({ userId: "u1", OR: [{ listId: { in: ["listA", "listB"] } }] });
    // Quiz options come from everything else, unfiled words included.
    expect(othersQuery.where).toEqual({ userId: "u1", OR: [{ listId: null }, { listId: { notIn: ["listA", "listB"] } }] });
  });

  it("can include the unfiled words", async () => {
    db("vocabularyList", "findMany").mockResolvedValue([{ id: "listA", name: "Environment", emoji: "🌍" }]);
    db("savedWord", "findMany").mockResolvedValueOnce([word("w1", null)]).mockResolvedValueOnce([]);
    const deck = await loadStudyDeck("u1", ["listA", "unfiled"]);
    expect(deck?.lists).toEqual([{ name: "Environment", emoji: "🌍" }, { name: "", emoji: "🔖" }]);
    const [deckQuery, othersQuery] = db("savedWord", "findMany").mock.calls.map((c) => c[0]);
    expect(deckQuery.where.OR).toEqual([{ listId: { in: ["listA"] } }, { listId: null }]);
    expect(othersQuery.where).toEqual({ userId: "u1", listId: { not: null, notIn: ["listA"] } });
  });

  it("studies only the unfiled words without reading any list", async () => {
    db("savedWord", "findMany").mockResolvedValueOnce([word("w1", null)]).mockResolvedValueOnce([]);
    const deck = await loadStudyDeck("u1", ["unfiled"]);
    expect(db("vocabularyList", "findMany")).not.toHaveBeenCalled();
    expect(deck?.lists).toEqual([{ name: "", emoji: "🔖" }]);
    expect(db("savedWord", "findMany").mock.calls[1][0].where).toEqual({ userId: "u1", listId: { not: null } });
  });

  it("returns null when none of the lists is the learner's", async () => {
    db("vocabularyList", "findMany").mockResolvedValue([]);
    expect(await loadStudyDeck("u2", ["listA"])).toBeNull();
    expect(await loadStudyDeck("u2", [])).toBeNull();
    expect(db("savedWord", "findMany")).not.toHaveBeenCalled();
  });
});
