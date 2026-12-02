import { test, expect } from "@playwright/test";

test.describe("Pricing page", () => {
  test("renders 3 plans with correct prices", async ({ page }) => {
    await page.goto("/pricing");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // All 3 prices visible (euros; the yearly price may be written 89,99 € in es/fr)
    await expect(page.getByText(/(€\s?0|\b0\s?€)(?![.,\d])/).first()).toBeVisible();
    await expect(page.getByText(/9[.,]99/).first()).toBeVisible();
    await expect(page.getByText(/89[.,]99/).first()).toBeVisible();

    // "Most Popular" badge on the highlighted plan
    await expect(page.getByText(/Most Popular|M[áa]s popular|Le plus populaire/)).toBeVisible();
  });

  test("Free plan CTA is 'Get Started Free'", async ({ page }) => {
    await page.goto("/pricing");
    await expect(
      page.getByRole("button", { name: /Get Started Free|Empezar gratis|Commencer gratuitement/i }),
    ).toBeVisible();
  });

  test("Pro plans show Subscribe buttons", async ({ page }) => {
    await page.goto("/pricing");
    const subs = page.getByRole("button", { name: /Subscribe|Suscribirse|S'abonner/i });
    await expect(subs).toHaveCount(2);
  });
});

test.describe("Pricing: what Pro adds", () => {
  test("each Pro feature has its demo, and the tabs switch between them", async ({ page }) => {
    // Reduced motion: every demo is shown complete and still.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/pricing");
    const tabs = page.locator('#pro [role="tab"]');
    await expect(tabs).toHaveCount(6);
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#pro-panel")).toContainText("I was born ___ 1998.");
    await tabs.nth(4).click();
    await expect(tabs.nth(4)).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#pro-panel")).toContainText("Reading 27/30");
    // No pause button when nothing moves.
    await expect(page.locator("#pro-panel").getByRole("button")).toHaveCount(0);
  });

  test("the demos play and can be paused", async ({ page }) => {
    await page.goto("/pricing");
    await page.locator("#pro").scrollIntoViewIfNeeded();
    const pause = page.locator("#pro-panel").getByRole("button");
    await expect(pause).toBeVisible();
    await pause.click();
    await expect(pause).toHaveAttribute("aria-label", /Play|Reproducir|Lecture/);
  });

  test("Free and Pro side by side, feature by feature", async ({ page }) => {
    await page.goto("/pricing");
    const rows = page.locator('#compare [role="row"]');
    await expect(rows).toHaveCount(17);
    await expect(page.locator("#compare")).toContainText(/Unlimited|Sin límite|Illimité/);
  });
});
