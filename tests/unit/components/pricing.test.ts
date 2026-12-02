import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/pricing" }));

const { ProShowcase, DEMOS } = await import("@/components/pricing/pro-showcase");
const { PlanCompare, PLAN_ROWS } = await import("@/components/pricing/plan-compare");
const { LessonAction } = await import("@/components/chat/tutor-actions");
const { LanguageProvider } = await import("@/components/i18n/language-provider");
const { en } = await import("@/i18n/dictionaries/en");
const { es } = await import("@/i18n/dictionaries/es");
const { fr } = await import("@/i18n/dictionaries/fr");
const { FREE_CHAT_DAILY_LIMIT, FREE_DAILY_LIMIT } = await import("@/lib/constants");

const render = (el: ReturnType<typeof h>) => renderToStaticMarkup(h(LanguageProvider, null, el));

describe("pricing: Pro in action", () => {
  it("starts complete (before it plays) on the tutor demo, with what Free gets instead", () => {
    const html = render(h(ProShowcase));
    expect((html.match(/role="tab"/g) ?? []).length).toBe(DEMOS.length);
    expect(html).toMatch(/aria-selected="true"[^>]*>.*Personal tutor/);
    expect(html).toContain("Prepositions of time: in, on, at");
    expect(html).toContain(`A general chat with ${FREE_CHAT_DAILY_LIMIT} messages a day`);
  });

  it("has every demo's texts in every language", () => {
    for (const dict of [en, es, fr]) {
      for (const d of DEMOS) {
        const demo = dict.pricing.showcase.demos[d.key];
        expect(demo.name.length, `${d.key}.name`).toBeGreaterThan(3);
        expect(demo.short.length, `${d.key}.short`).toBeGreaterThan(3);
      }
    }
  });
});

describe("pricing: Free vs Pro", () => {
  it("takes Free's limits from the app's own constants", () => {
    const free = Object.fromEntries(PLAN_ROWS.map((r) => [r.key, r.free]));
    expect(free.written).toEqual({ perDay: FREE_DAILY_LIMIT.written });
    expect(free.listening).toEqual({ perDay: FREE_DAILY_LIMIT.listening });
    expect(PLAN_ROWS.every((r) => r.pro !== "no")).toBe(true);
  });

  it("names every row in every language and fills in the chat limit", () => {
    for (const dict of [en, es, fr]) for (const r of PLAN_ROWS) expect(dict.pricing.compare.rows[r.key]).toBeTruthy();
    const html = render(h(PlanCompare));
    expect((html.match(/role="row"/g) ?? []).length).toBe(PLAN_ROWS.length + 1);
    expect(html).toContain(`General chat, ${FREE_CHAT_DAILY_LIMIT} messages a day`);
    expect(html).toContain("3 a day");
    expect(html).toContain("Not included");
  });
});

describe("chat: suggested lesson", () => {
  it("offers the lesson, says when it uses the learner's own mistakes, and lets them say no", () => {
    const own = render(h(LessonAction, { action: { type: "start_lesson", topic: "Prepositions of time", focus: "prepositions" }, question: "in, on, at?" }));
    expect(own).toContain("Prepositions of time");
    expect(own).toContain("your own mistakes of this kind");
    expect(own).toContain("Yes, start the lesson");
    expect(own).toContain("Not now");
    const general = render(h(LessonAction, { action: { type: "start_lesson", topic: "Inversion", focus: null } }));
    expect(general).toContain("The rule explained and 10 marked exercises");
  });
});
