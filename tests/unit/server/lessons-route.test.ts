import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/prisma")).prismaMock }));
vi.mock("@/lib/user", () => ({ getCurrentUser: vi.fn(), isProUser: vi.fn(), consumeAiAssist: vi.fn() }));
vi.mock("@/lib/teacher-server", () => ({ canStartLesson: vi.fn(), cefrFor: () => "B2", loadMarkedDrafts: vi.fn() }));
vi.mock("@/lib/ai-provider", () => ({ generateJSON: vi.fn() }));

import { db, resetDb } from "../helpers/prisma";
import { consumeAiAssist, getCurrentUser, isProUser } from "@/lib/user";
import { canStartLesson, loadMarkedDrafts } from "@/lib/teacher-server";
import { generateJSON } from "@/lib/ai-provider";
import { POST } from "@/app/api/teacher/lessons/route";

const lesson = {
  title: "Used to y would", intro: "Hábitos del pasado.",
  rules: [{ title: "Estados", explanation: "Would no va con estados.", examples: [{ wrong: "I would live there.", right: "I used to live there." }] }],
  tip: "Úsalo en tu writing.",
  exercises: Array.from({ length: 10 }, (_, i) => ({ kind: "choice", question: `Q${i} I ___ live there.`, options: ["used to", "would"], answer: 0, explanation: "Estado." })),
};
const post = (body: unknown) => POST(new Request("http://x/api/teacher/lessons", { method: "POST", body: JSON.stringify(body) }));
const draft = (tag: string) => ({
  createdAt: new Date(), text: "I arrived to Madrid.",
  feedback: { issues: [{ start: 10, end: 12, quote: "to", correction: "in", category: "grammar", tag, explanation: "arrive in a city" }] },
});

beforeEach(() => {
  resetDb();
  vi.clearAllMocks();
  vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1", examLevel: "ISE_II" } as never);
  vi.mocked(isProUser).mockReturnValue(true);
  vi.mocked(consumeAiAssist).mockResolvedValue(true);
  vi.mocked(canStartLesson).mockResolvedValue(true);
  vi.mocked(loadMarkedDrafts).mockResolvedValue([draft("prepositions")] as never);
  vi.mocked(generateJSON).mockResolvedValue(lesson);
  db("grammarSession", "create").mockResolvedValue({ id: "g1" });
});

describe("POST /api/teacher/lessons", () => {
  it("creates a lesson on the topic asked in the chat, with the question as context", async () => {
    const res = await post({ topic: "Used to vs would", question: "¿Qué diferencia hay?", locale: "es" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: "g1" });
    const prompt = vi.mocked(generateJSON).mock.calls[0][0];
    expect(prompt).toContain('"Used to vs would"');
    expect(prompt).toContain('"¿Qué diferencia hay?"');
    expect(prompt).toMatch(/no recorded mistakes/);
    expect(db("grammarSession", "create")).toHaveBeenCalledWith({ data: expect.objectContaining({ focus: "topic:Used to vs would", exerciseType: "lesson" }) });
  });

  it("brings the learner's own mistakes when the topic matches one of their error types", async () => {
    await post({ topic: "Preposiciones de tiempo", focus: "prepositions" });
    const prompt = vi.mocked(generateJSON).mock.calls[0][0];
    expect(prompt).toContain('"Preposiciones de tiempo"');
    expect(prompt).toContain('Wrong part: "to" → correction: "in"');
    expect(prompt).toMatch(/REAL mistakes/);
    expect(db("grammarSession", "create")).toHaveBeenCalledWith({ data: expect.objectContaining({ focus: "topic:Preposiciones de tiempo" }) });
  });

  it("keeps topic lessons for Pro: a free learner gets an upsell", async () => {
    vi.mocked(isProUser).mockReturnValue(false);
    const res = await post({ topic: "Inversion" });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "PRO", upsell: true });
    expect(generateJSON).not.toHaveBeenCalled();
  });

  it("still makes the Teacher's lessons on an error type, for free learners too", async () => {
    vi.mocked(isProUser).mockReturnValue(false);
    const res = await post({ focus: "prepositions" });
    expect(res.status).toBe(200);
    expect(db("grammarSession", "create")).toHaveBeenCalledWith({ data: expect.objectContaining({ focus: "prepositions" }) });
  });

  it("rejects a missing topic, applies the daily limits and needs a session", async () => {
    expect((await post({ topic: "!!" })).status).toBe(400);
    vi.mocked(canStartLesson).mockResolvedValueOnce(false);
    expect(await (await post({ topic: "Inversion" })).json()).toMatchObject({ code: "DAILY_LIMIT" });
    vi.mocked(consumeAiAssist).mockResolvedValueOnce(false);
    expect(await (await post({ topic: "Inversion" })).json()).toMatchObject({ code: "AI_LIMIT" });
    vi.mocked(getCurrentUser).mockResolvedValueOnce(null);
    expect((await post({ topic: "Inversion" })).status).toBe(401);
  });

  it("answers 503 when no model writes a usable lesson", async () => {
    vi.mocked(generateJSON).mockResolvedValue({ nope: true });
    const res = await post({ topic: "Inversion" });
    expect(res.status).toBe(503);
    expect(generateJSON).toHaveBeenCalledTimes(2);
  });
});
