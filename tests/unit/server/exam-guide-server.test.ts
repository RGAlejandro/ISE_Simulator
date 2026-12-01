import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/prisma")).prismaMock }));

import { db, resetDb } from "../helpers/prisma";
import { loadGuidePersonal } from "@/lib/exam-guide-server";

const now = new Date("2026-12-01T10:00:00Z");
const user = { id: "u1", examLevel: "ISE_III" as const, examModules: "READING_WRITING" as const, examDate: new Date("2026-12-02T00:00:00Z") };
const issue = (tag: string, quote = "x") => ({ start: 0, end: 1, quote, correction: "y", category: "grammar", tag, explanation: `rule for ${tag}` });
const draft = (days: number, tags: string[]) => ({
  createdAt: new Date(now.getTime() - days * 86_400_000), wordCount: 200, feedback: { issues: tags.map((t) => issue(t, `${t}!`)) },
});

beforeEach(() => {
  resetDb();
  vi.clearAllMocks();
});

describe("exam guide for a signed-in learner", () => {
  it("brings the level, module, days left and the most repeated mistake", async () => {
    db("writingDraft", "findMany").mockResolvedValue([
      draft(1, ["articles", "prepositions"]),
      draft(3, ["articles"]),
      draft(5, ["articles", "linking"]),
      { createdAt: now, wordCount: 0, feedback: null },
    ]);
    const p = await loadGuidePersonal(user, now);
    expect(p).toMatchObject({ level: "ISE_III", modules: "READING_WRITING", examDate: "2026-12-02", daysLeft: 1 });
    expect(p.mistake).toMatchObject({ tag: "articles", count: 3, quote: "articles!", correction: "y", explanation: "rule for articles" });
    expect(db("writingDraft", "findMany")).toHaveBeenCalledWith(expect.objectContaining({
      where: { version: 1, practice: { userId: "u1", hiddenAt: null } }, take: 20,
    }));
  });

  it("leaves out a past exam date and copes with no writings yet", async () => {
    db("writingDraft", "findMany").mockResolvedValue([]);
    const p = await loadGuidePersonal({ ...user, examDate: new Date("2026-11-20T00:00:00Z") }, now);
    expect(p).toMatchObject({ examDate: null, daysLeft: null, mistake: null });
    const none = await loadGuidePersonal({ ...user, examDate: null, examLevel: null }, now);
    expect(none).toMatchObject({ level: null, examDate: null, daysLeft: null });
  });
});
