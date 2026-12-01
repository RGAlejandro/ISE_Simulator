import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/tips" }));

const { TipsClient } = await import("@/app/(app)/tips/tips-client");
const { LanguageProvider } = await import("@/components/i18n/language-provider");
const { examFormat } = await import("@/lib/exam-sprint-server");
const { EXAM_LEVELS } = await import("@/lib/constants");

type Props = Parameters<typeof TipsClient>[0];
const levels = EXAM_LEVELS.map((l) => ({ value: l.value, label: `${l.label} (${l.cefr})`, format: examFormat(l.value) })) as Props["levels"];
const render = (p: Partial<Props> = {}) => renderToStaticMarkup(h(LanguageProvider, null, h(TipsClient, { levels, personal: null, signedIn: false, ...p })));
const order = (html: string) => [...html.matchAll(/<section[^>]*id="([^"]+)"/g)].map((m) => m[1]);

describe("exam guide", () => {
  it("shows a visitor every section, the exam minute by minute and how to sign in for a personal guide", () => {
    const html = render();
    expect(order(html)).toEqual(["reading-tasks", "reading-into-writing", "extended-writing", "genres", "oral-topic", "oral-conversation", "exam-strategy"]);
    expect(html).toContain("The exam, minute by minute");
    expect(html).toContain("Task 4 · Extended writing");
    expect(html).toContain("80–120 min");
    // ISE II by default: no Collaborative before ISE II, here it's there.
    expect(html).toContain(">Collaborative<");
    expect(html).toContain('href="/sign-in?redirect_url=%2Ftips"');
    expect(html).toContain('href="/practice?start=written"');
    expect(html).toContain("Myth or fact?");
    expect(html).toContain("0 of 6 sections read");
    expect(html).not.toContain("Your goal");
  });

  it("adapts to the learner: their level, their module first and their most repeated mistake", () => {
    const html = render({
      signedIn: true,
      personal: {
        level: "ISE_I", modules: "SPEAKING_LISTENING", examDate: "2026-12-02", daysLeft: 1,
        mistake: { tag: "articles", count: 4, quote: "the society", correction: "society", explanation: "No article for general nouns." },
      },
    });
    expect(order(html).slice(0, 2)).toEqual(["oral-topic", "oral-conversation"]);
    expect(html).toMatch(/aria-pressed="true"[^>]*>ISE I \(B1\)</);
    // ISE I has no Collaborative task.
    expect(html).not.toContain(">Collaborative<");
    expect(html).toContain("Your goal");
    expect(html).toContain("4× in your writings");
    expect(html).toContain("the society");
    expect(html).toContain('href="/quiz"');
    expect(html).toContain("tomorrow");
    expect(html).not.toContain("redirect_url=%2Ftips");
  });

  it("marks the example mistakes as the Writing Lab does", () => {
    const html = render();
    expect(html).toContain("depends of");
    expect(html).toContain("decoration-wavy");
    expect(html).toContain("Why did you choose this topic?");
  });
});
