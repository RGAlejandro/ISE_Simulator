import { describe, expect, it } from "vitest";
import { LOADER_SECONDS, MAX_PROGRESS, PAGE_MS, handwritingPath, loaderPage, loaderProgress, loaderSlow, loaderStep } from "@/lib/loader";
import { en } from "@/i18n/dictionaries/en";
import { es } from "@/i18n/dictionaries/es";
import { fr } from "@/i18n/dictionaries/fr";

describe("book loader timing", () => {
  it("moves through the steps over the usual duration and waits on the last one", () => {
    expect([0, 4_999, 5_000, 10_000, 15_000, 19_999].map((t) => loaderStep(t, 20, 4))).toEqual([0, 0, 1, 2, 3, 3]);
    expect(loaderStep(90_000, 20, 4)).toBe(3);
    expect(loaderStep(5_000, 20, 1)).toBe(0);
    expect(loaderStep(-1, 20, 3)).toBe(0);
  });

  it("fills the bar to about three quarters at the usual duration, never to the end", () => {
    expect(loaderProgress(0, 20)).toBe(0);
    expect(loaderProgress(20_000, 20)).toBeGreaterThan(0.7);
    expect(loaderProgress(20_000, 20)).toBeLessThan(0.8);
    expect(loaderProgress(10 * 60_000, 20)).toBeLessThanOrEqual(MAX_PROGRESS);
    expect(loaderProgress(1000, 0)).toBe(0);
  });

  it("says when it's taking clearly longer, and turns a page every few seconds", () => {
    expect(loaderSlow(25_000, 20)).toBe(false);
    expect(loaderSlow(31_000, 20)).toBe(true);
    expect([0, PAGE_MS - 1, PAGE_MS, 3 * PAGE_MS + 5].map(loaderPage)).toEqual([0, 0, 1, 3]);
  });

  it("draws a wavy handwritten line from start to end", () => {
    const d = handwritingPath(12, 60, 29, 2);
    expect(d.startsWith("M12 29 q")).toBe(true);
    expect(d.split(" q").length - 1).toBeGreaterThanOrEqual(8);
    expect(handwritingPath(12, 12, 29, 1)).toBe("M12 29");
  });

  it("has the steps of every kind of wait in every language", () => {
    for (const dict of [en, es, fr]) {
      for (const kind of Object.keys(LOADER_SECONDS) as (keyof typeof LOADER_SECONDS)[]) {
        expect(dict.loader.steps[kind].length, `${kind}`).toBeGreaterThanOrEqual(2);
        expect(dict.loader.steps[kind].length).toBe(en.loader.steps[kind].length);
      }
    }
  });
});
