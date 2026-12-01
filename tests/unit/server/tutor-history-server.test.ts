import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/prisma")).prismaMock }));

import { db, resetDb } from "../helpers/prisma";
import {
  conversationSize, deleteConversation, listConversations, loadConversation, openingConversation, saveExchange,
} from "@/lib/tutor-history-server";
import { MAX_CONVERSATIONS } from "@/lib/tutor-history";

const NOW = new Date("2026-11-30T18:00:00Z");
const CUTOFF = new Date("2026-09-01T18:00:00Z");

beforeEach(() => resetDb());

describe("listConversations", () => {
  it("lists the learner's unexpired conversations, newest first", async () => {
    db("tutorConversation", "findMany").mockResolvedValue([{ id: "c1", title: "Hola", updatedAt: NOW }]);
    expect(await listConversations("u1", NOW)).toEqual([{ id: "c1", title: "Hola", updatedAt: NOW.toISOString() }]);
    expect(db("tutorConversation", "findMany")).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "u1", updatedAt: { gte: CUTOFF } },
      orderBy: { updatedAt: "desc" },
      take: MAX_CONVERSATIONS,
    }));
  });
});

describe("loadConversation", () => {
  it("only loads the learner's own, unexpired conversation", async () => {
    db("tutorConversation", "findFirst").mockResolvedValue({
      id: "c1", title: "T",
      messages: [
        { role: "user", content: "Hi", meta: { photos: 1 } },
        { role: "assistant", content: "Hello", meta: null },
        { role: "weird", content: "?", meta: "bad" },
      ],
    });
    const conv = await loadConversation("u1", "c1", NOW);
    expect(conv?.messages).toEqual([
      { role: "user", content: "Hi", meta: { photos: 1 } },
      { role: "assistant", content: "Hello", meta: null },
      { role: "user", content: "?", meta: null },
    ]);
    expect(db("tutorConversation", "findFirst").mock.calls[0][0].where).toEqual({ id: "c1", userId: "u1", updatedAt: { gte: CUTOFF } });
    db("tutorConversation", "findFirst").mockResolvedValue(null);
    expect(await loadConversation("u2", "c1", NOW)).toBeNull();
  });
});

describe("openingConversation", () => {
  const conv = { id: "c1", title: "T", messages: [{ role: "user", content: "Hi", meta: { documents: [{ name: "a.pdf", text: "secret" }] } }] };

  it("opens the conversation asked for, without document text", async () => {
    db("tutorConversation", "findFirst").mockResolvedValue(conv);
    expect(await openingConversation("u1", { requested: "c1" }, NOW)).toEqual({ id: "c1", messages: [{ role: "user", content: "Hi", documents: ["a.pdf"] }] });
  });

  it("reopens the latest conversation only if it's recent", async () => {
    db("tutorConversation", "findFirst")
      .mockResolvedValueOnce({ id: "c1", updatedAt: new Date("2026-11-30T10:00:00Z") })
      .mockResolvedValueOnce(conv);
    expect((await openingConversation("u1", {}, NOW))?.id).toBe("c1");
    db("tutorConversation", "findFirst").mockResolvedValueOnce({ id: "c1", updatedAt: new Date("2026-11-28T10:00:00Z") });
    expect(await openingConversation("u1", {}, NOW)).toBeNull();
    db("tutorConversation", "findFirst").mockResolvedValueOnce(null);
    expect(await openingConversation("u1", {}, NOW)).toBeNull();
  });

  it("starts fresh when asked, and ignores a conversation that's gone", async () => {
    expect(await openingConversation("u1", { requested: "c1", fresh: true }, NOW)).toBeNull();
    expect(db("tutorConversation", "findFirst")).not.toHaveBeenCalled();
    db("tutorConversation", "findFirst").mockResolvedValue(null);
    expect(await openingConversation("u1", { requested: "nope" }, NOW)).toBeNull();
  });
});

describe("saveExchange", () => {
  const user = { content: "Corrige esto", meta: { documents: [{ name: "essay.docx", text: "Text" }] } };
  const reply = { content: "Aquí tienes", meta: { usedData: ["documents" as const] } };

  it("adds the exchange to an existing conversation, in order", async () => {
    db("tutorConversation", "update").mockResolvedValue({ id: "c1", title: "T" });
    expect(await saveExchange("u1", "c1", user, reply, NOW)).toEqual({ id: "c1", title: "T" });
    const call = db("tutorConversation", "update").mock.calls[0][0];
    expect(call.where).toEqual({ id: "c1", userId: "u1" });
    const [u, a] = call.data.messages.create;
    expect(u).toMatchObject({ role: "user", content: "Corrige esto", meta: user.meta, createdAt: NOW });
    expect(a).toMatchObject({ role: "assistant", content: "Aquí tienes", meta: reply.meta });
    expect(a.createdAt.getTime()).toBe(NOW.getTime() + 1);
    expect(db("tutorConversation", "create")).not.toHaveBeenCalled();
  });

  it("starts a conversation, clearing expired ones and the oldest beyond the cap", async () => {
    db("tutorConversation", "deleteMany").mockResolvedValue({ count: 1 });
    db("tutorConversation", "findMany").mockResolvedValue([{ id: "old1" }, { id: "old2" }]);
    db("tutorConversation", "create").mockResolvedValue({ id: "c9", title: "Corrige esto" });
    expect(await saveExchange("u1", null, { content: "  Corrige   esto ", meta: null }, { content: "Ok", meta: null }, NOW)).toEqual({ id: "c9", title: "Corrige esto" });
    expect(db("tutorConversation", "deleteMany").mock.calls[0][0]).toEqual({ where: { updatedAt: { lt: CUTOFF } } });
    expect(db("tutorConversation", "findMany").mock.calls[0][0]).toMatchObject({ where: { userId: "u1" }, skip: MAX_CONVERSATIONS - 1 });
    expect(db("tutorConversation", "deleteMany").mock.calls[1][0]).toEqual({ where: { id: { in: ["old1", "old2"] } } });
    const data = db("tutorConversation", "create").mock.calls[0][0].data;
    expect(data.title).toBe("Corrige esto");
    expect(data.messages.create[0].meta).toBeUndefined();
  });

  it("titles a conversation started with only a document after it", async () => {
    db("tutorConversation", "deleteMany").mockResolvedValue({ count: 0 });
    db("tutorConversation", "findMany").mockResolvedValue([]);
    db("tutorConversation", "create").mockResolvedValue({ id: "c2", title: "essay.docx" });
    await saveExchange("u1", null, { content: "", meta: user.meta }, reply, NOW);
    expect(db("tutorConversation", "deleteMany")).toHaveBeenCalledTimes(1);
    expect(db("tutorConversation", "create").mock.calls[0][0].data.title).toBe("essay.docx");
  });
});

describe("deleteConversation / conversationSize", () => {
  it("deletes only the learner's own conversation", async () => {
    db("tutorConversation", "deleteMany").mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    expect(await deleteConversation("u1", "c1")).toBe(true);
    expect(db("tutorConversation", "deleteMany").mock.calls[0][0]).toEqual({ where: { id: "c1", userId: "u1" } });
    expect(await deleteConversation("u2", "c1")).toBe(false);
  });

  it("counts a conversation's messages", async () => {
    db("tutorMessage", "count").mockResolvedValue(12);
    expect(await conversationSize("c1")).toBe(12);
  });
});
