import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("../helpers/prisma")).prismaMock }));
vi.mock("@/lib/user", () => ({ getCurrentUser: vi.fn(), isProUser: vi.fn(() => true), consumeAiAssist: vi.fn() }));
vi.mock("@/lib/ai-provider", () => ({ generateJSON: vi.fn() }));

import { db, resetDb } from "../helpers/prisma";
import { consumeAiAssist, getCurrentUser } from "@/lib/user";
import { generateJSON } from "@/lib/ai-provider";
import { POST as complete } from "@/app/api/teacher/lessons/[id]/complete/route";
import { POST as review } from "@/app/api/teacher/lessons/[id]/review/route";
import { applyReview, readLessonFeedback, reviewItems, type LessonExercise } from "@/lib/teacher";

const exercises: LessonExercise[] = [
  { id: "e1", kind: "gap", sentence: "It depends ___ you.", hint: "preposición", accepted: ["on"], explanation: "depend on" },
  { id: "e2", kind: "choice", question: "I ___ there.", options: ["used to live", "would live"], answer: 0, explanation: "state" },
  { id: "e3", kind: "fix", sentence: "I am agree.", highlight: "am agree", accepted: ["agree"], explanation: "no be", own: false },
];
const params = { params: Promise.resolve({ id: "g1" }) };
const req = (body: unknown) => new Request("http://x", { method: "POST", body: JSON.stringify(body) });
const lesson = (over: Record<string, unknown> = {}) => ({
  id: "g1", userId: "u1", exerciseType: "lesson", focus: "prepositions", questions: exercises,
  lesson: { mistakes: [] }, completedAt: null, feedback: null, score: null, ...over,
});

beforeEach(() => {
  resetDb();
  vi.clearAllMocks();
  vi.mocked(getCurrentUser).mockResolvedValue({ id: "u1" } as never);
  vi.mocked(consumeAiAssist).mockResolvedValue(true);
  db("grammarSession", "update").mockResolvedValue({});
  db("grammarSession", "updateMany").mockResolvedValue({ count: 1 });
});

describe("checking a lesson", () => {
  it("answers at once, without waiting for the AI, and leaves the review pending", async () => {
    db("grammarSession", "findUnique").mockResolvedValue(lesson());
    const res = await complete(req({ answers: { e1: "of", e2: "0", e3: "" } }), params);
    const data = await res.json();
    expect(generateJSON).not.toHaveBeenCalled();
    expect(data).toMatchObject({ score: 1, review: "pending" });
    expect(data.results.map((r: { ok: boolean }) => r.ok)).toEqual([false, true, false]);
    expect(db("grammarSession", "update")).toHaveBeenCalledWith({
      where: { id: "g1" }, data: expect.objectContaining({ score: 1, completedAt: expect.any(Date), feedback: expect.objectContaining({ review: "pending" }) }),
    });
  });

  it("has nothing to review when every wrong answer is blank", async () => {
    db("grammarSession", "findUnique").mockResolvedValue(lesson());
    const data = await (await complete(req({ answers: { e1: "on", e2: "0" } }), params)).json();
    expect(data).toMatchObject({ score: 2, review: "none" });
  });

  it("gives back a lesson already checked as it is", async () => {
    db("grammarSession", "findUnique").mockResolvedValue(lesson({ completedAt: new Date(), score: 3, feedback: { results: [], comment: "Bien", review: "done" } }));
    expect(await (await complete(req({}), params)).json()).toMatchObject({ score: 3, comment: "Bien", review: "done" });
    expect(db("grammarSession", "update")).not.toHaveBeenCalled();
  });
});

describe("the teacher's review", () => {
  const checked = () => lesson({
    completedAt: new Date(), score: 1,
    feedback: {
      review: "pending", comment: "",
      results: [
        { id: "e1", given: "upon", ok: false, expected: "on", explanation: "depend on" },
        { id: "e2", given: "0", ok: true, expected: "used to live", explanation: "state" },
        { id: "e3", given: "I am agree", ok: false, expected: "agree", explanation: "no be" },
      ],
    },
  });

  it("accepts what is also right, explains the rest, and raises the score", async () => {
    db("grammarSession", "findUnique").mockResolvedValue(checked());
    vi.mocked(generateJSON).mockResolvedValue({
      verdicts: [{ id: "e1", ok: true, feedback: "Upon también vale, más formal." }, { id: "e3", ok: false, feedback: "Agree ya es verbo." }],
      comment: "Vas bien con las preposiciones.",
    });
    const data = await (await review(req({ locale: "es" }), params)).json();
    expect(data).toMatchObject({ score: 2, review: "done", comment: "Vas bien con las preposiciones." });
    expect(data.results[0]).toMatchObject({ ok: true, note: "Upon también vale, más formal." });
    expect(data.results[2]).toMatchObject({ ok: false, why: "Agree ya es verbo." });
    // Claimed first, so a second call doesn't pay for it twice.
    expect(db("grammarSession", "updateMany")).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "g1", feedback: { path: ["review"], equals: "pending" } } }));
    expect(vi.mocked(generateJSON).mock.calls[0][0]).toContain('"upon"');
  });

  it("doesn't run twice: a lesson already claimed or reviewed comes back as it is", async () => {
    db("grammarSession", "findUnique").mockResolvedValue(checked());
    db("grammarSession", "updateMany").mockResolvedValue({ count: 0 });
    expect(await (await review(req({}), params)).json()).toMatchObject({ review: "running", score: 1 });
    db("grammarSession", "findUnique").mockResolvedValue(lesson({ completedAt: new Date(), score: 2, feedback: { results: [], comment: "x", review: "done" } }));
    expect(await (await review(req({}), params)).json()).toMatchObject({ review: "done", score: 2 });
    expect(generateJSON).not.toHaveBeenCalled();
  });

  it("keeps the standard explanations when the AI fails or the daily AI limit is reached", async () => {
    db("grammarSession", "findUnique").mockResolvedValue(checked());
    vi.mocked(generateJSON).mockRejectedValue(new Error("quota"));
    expect(await (await review(req({}), params)).json()).toMatchObject({ review: "none", score: 1 });
    vi.mocked(consumeAiAssist).mockResolvedValue(false);
    expect(await (await review(req({}), params)).json()).toMatchObject({ review: "none", score: 1 });
  });

  it("needs a checked lesson of the learner's own", async () => {
    db("grammarSession", "findUnique").mockResolvedValue(lesson());
    expect((await review(req({}), params)).status).toBe(404);
    db("grammarSession", "findUnique").mockResolvedValue(lesson({ completedAt: new Date(), userId: "other" }));
    expect((await review(req({}), params)).status).toBe(404);
    vi.mocked(getCurrentUser).mockResolvedValueOnce(null);
    expect((await review(req({}), params)).status).toBe(401);
  });
});

describe("review helpers", () => {
  it("sends only the non-blank wrong answers, with the chosen option's text", () => {
    const results = [
      { id: "e1", given: "", ok: false, expected: "on", explanation: "" },
      { id: "e2", given: "1", ok: false, expected: "used to live", explanation: "" },
      { id: "e3", given: "agree", ok: true, expected: "agree", explanation: "" },
    ];
    expect(reviewItems(exercises, results)).toEqual([{ id: "e2", task: expect.any(String), expected: ["used to live"], given: "would live", why: "state" }]);
  });

  it("only changes the answers that were reviewed, and ignores junk", () => {
    const base = [
      { id: "e1", given: "upon", ok: false, expected: "on", explanation: "" },
      { id: "e2", given: "x", ok: false, expected: "y", explanation: "" },
    ];
    const r = applyReview(base, { verdicts: [{ id: "e1", ok: true, feedback: " fine  too " }, { id: "e2", ok: true }, null], comment: 5 }, new Set(["e1"]));
    expect(r.results.map((x) => x.ok)).toEqual([true, false]);
    expect(r.results[0].note).toBe("fine too");
    expect(r.comment).toBe("");
    expect(base[0].ok).toBe(false);
    expect(applyReview(base, null, new Set(["e1"])).results).toEqual(base);
  });

  it("reads the review state back, dropping unknown values", () => {
    expect(readLessonFeedback({ results: [], comment: "", review: "pending" })?.review).toBe("pending");
    expect(readLessonFeedback({ results: [], comment: "", review: "weird" })).toEqual({ results: [], comment: "" });
  });
});
