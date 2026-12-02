import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

const { BookLoader } = await import("@/components/notebook/book-loader");
const { LanguageProvider } = await import("@/components/i18n/language-provider");

const render = (props: Parameters<typeof BookLoader>[0]) => renderToStaticMarkup(h(LanguageProvider, null, h(BookLoader, props)));

describe("book loader", () => {
  it("shows the book being written, the steps of the work and a myth to answer", () => {
    const html = render({ kind: "lesson", title: "Preparing your lesson…", hint: "About 20 seconds.", overlay: true });
    expect(html).toContain("fixed inset-0");
    expect(html).toContain("book-pen");
    expect((html.match(/book-ink/g) ?? []).length).toBe(5);
    expect(html).toContain("Preparing your lesson…");
    expect(html).toContain("Reading your mistakes");
    expect(html).toContain("Checking every answer");
    expect(html).toContain('role="status"');
    expect(html).toContain("Meanwhile · Myth or fact?");
    // No page has been turned yet.
    expect(html).not.toContain("book-flip");
  });

  it("fits inline, with the steps of its own task and without the myth if asked", () => {
    const html = render({ kind: "marking", title: "Marking…", meanwhile: false });
    expect(html).not.toContain("fixed inset-0");
    expect(html).toContain("Scoring Trinity&#x27;s criteria");
    expect(html).not.toContain("Meanwhile");
  });
});
