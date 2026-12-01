import { createElement as h, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ signedIn: true, pathname: "/dashboard" }));

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ isSignedIn: state.signedIn }),
  UserButton: () => null,
  SignInButton: ({ children }: { children: ReactNode }) => children,
  SignUpButton: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));
vi.mock("@/components/ui/theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/components/layout/language-toggle", () => ({ LanguageToggle: () => null }));

const { Navbar } = await import("@/components/layout/navbar");
const { LanguageProvider } = await import("@/components/i18n/language-provider");

type Props = Parameters<typeof Navbar>[0];
const render = (props: Props = {}) => renderToStaticMarkup(h(LanguageProvider, null, h(Navbar, props)));
/** The links of the desktop row (the "More" menu opens on click, so it isn't in the markup). */
const desktopLinks = (html: string) => {
  const nav = html.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)?.[1] ?? "";
  return [...nav.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1]);
};

describe("Navbar", () => {
  beforeEach(() => {
    state.signedIn = true;
    state.pathname = "/dashboard";
  });

  it("shows a learner the four sections and More, without pricing or admin", () => {
    const html = render({ isPro: false });
    expect(desktopLinks(html)).toEqual(["/dashboard", "/practice", "/readiness", "/chat"]);
    expect(html).toContain("More");
    expect(html).not.toContain('href="/admin"');
    // The plan badge is still the way to pricing.
    expect(html).toContain('href="/pricing"');
  });

  it("adds the exam plan with its countdown in the last two weeks", () => {
    expect(desktopLinks(render({ sprintDays: 1 }))).toContain("/exam-plan");
    expect(render({ sprintDays: 1 })).toContain("tomorrow");
    expect(render({ sprintDays: 0 })).toContain("today");
    expect(render({ sprintDays: 5 })).toContain("5 days");
    expect(desktopLinks(render({ sprintDays: null }))).not.toContain("/exam-plan");
  });

  it("keeps Admin out of the main row", () => {
    expect(desktopLinks(render({ isAdmin: true }))).not.toContain("/admin");
  });

  it("shows visitors the public sections", () => {
    state.signedIn = false;
    const links = desktopLinks(render({ sprintDays: 2, isAdmin: true }));
    expect(links).toEqual(["/#features", "/#how-it-works", "/#pricing", "/tips"]);
  });
});
