import { test, expect } from "@playwright/test";

test.describe("Exam guide (/tips)", () => {
  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await page.goto("/tips");
  });

  test("renders the timeline and every section", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: /minute by minute|minuto a minuto|minute par minute/i })).toBeVisible();

    const slugs = [
      "reading-tasks",
      "reading-into-writing",
      "extended-writing",
      "genres",
      "oral-topic",
      "oral-conversation",
      "exam-strategy",
    ];
    for (const slug of slugs) {
      await expect(page.locator(`#${slug}`)).toBeVisible();
    }
  });

  test("the Reading & Writing filter hides the speaking sections", async ({ page }) => {
    await page.getByRole("button", { name: /^Reading & Writing · \d+$/ }).click();
    await expect(page.locator("#reading-tasks")).toBeVisible();
    await expect(page.locator("#oral-conversation")).toHaveCount(0);
  });

  test("the level changes the timeline: no Collaborative task before ISE II", async ({ page }) => {
    await page.getByRole("button", { name: /^ISE I \(B1\)$/ }).click();
    await expect(page.getByText("Collaborative", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: /^ISE III \(C1\)$/ }).click();
    await expect(page.getByText("Collaborative", { exact: true })).toHaveCount(1);
  });

  test("answering a section's myth-or-fact marks it as read, and it's remembered", async ({ page }) => {
    const section = page.locator("#reading-tasks");
    for (let i = 0; i < 3; i++) {
      await section.getByRole("button", { name: /^(Myth|Mito|Mythe)$/ }).nth(i).click();
    }
    await expect(section.getByText(/^(Read|Leído|Lu)$/)).toBeVisible();
    await page.reload();
    await expect(page.locator("#reading-tasks").getByText(/^(Read|Leído|Lu)$/)).toBeVisible();
  });

  test("tapping a marked mistake shows its correction", async ({ page }) => {
    await page.locator("#extended-writing").getByRole("button", { name: "depends of" }).click();
    await expect(page.locator("#extended-writing").getByText("depends on", { exact: true })).toBeVisible();
  });

  test("bottom call to action", async ({ page }) => {
    await expect(page.getByRole("link", { name: /Start a full exam|examen completo|examen complet/i }).first()).toBeVisible();
  });
});
