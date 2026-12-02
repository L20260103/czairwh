import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

async function railProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const rail = document.querySelector(".fold-rail");
    if (!(rail instanceof HTMLElement) || getComputedStyle(rail).display === "none") return ["rail hidden"];
    const box = rail.getBoundingClientRect();
    const problems: string[] = [];
    const overflow = rail.scrollHeight - rail.clientHeight;
    if (overflow > 1) problems.push(`overflow ${Math.round(overflow)}`);
    for (const link of rail.querySelectorAll("a")) {
      const item = link.getBoundingClientRect();
      const name = (link.textContent || "").trim();
      if (item.height < 8) problems.push(`${name} empty`);
      if (item.top < box.top - 1 || item.bottom > box.bottom + 1) problems.push(`${name} clipped`);
      if (item.right > box.right + 1) problems.push(`${name} cut on the right`);
    }
    return problems;
  });
}

test.describe("custom items", () => {
  test("lists both custom receipts with the full supplier name", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/custom");
    await expect(page.getByTestId("custom-row")).toHaveCount(2);
    await expect(page.getByTestId("custom-row").filter({ hasText: "PO14931" })).toContainText("Return Air Box");
    await expect(page.getByTestId("custom-row").filter({ hasText: "PO14859" })).toContainText("1000 x 210 RA box");
    await expect(page.getByTestId("custom-supplier")).toHaveText(["Ideal Vent Supply", "Ideal Vent Supply"]);
    const opacity = await page.locator(".app-large-title").evaluate((el) => getComputedStyle(el).opacity);
    expect(opacity).toBe("1");
    await page.goto("#/materials");
    await expect(page.getByText("Return Air Box 790L")).toHaveCount(0);
  });

  test("requires a PO number before saving", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("#/custom");
    await page.getByTestId("custom-receive").click();
    await page.getByTestId("custom-save").click();
    await expect(page.getByText("Enter the PO number.")).toBeVisible();
  });

  test("the receipt flow links to custom items", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/move?type=receipt");
    await page.getByTestId("custom-receipt-link").click();
    await expect(page.getByTestId("custom-receipt-form")).toBeVisible();
  });

  test("desktop filters, status, and issue read as chips and a button", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("#/custom");
    const selected = page.getByRole("button", { name: /In warehouse/ });
    const idle = page.getByRole("button", { name: "Include issued" });
    await expect(selected).toBeVisible();
    expect(await selected.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(232, 244, 252)");
    expect(await idle.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(243, 246, 248)");
    expect(await idle.evaluate((el) => parseFloat(getComputedStyle(el).borderRadius))).toBeGreaterThan(12);
    const status = page.getByTestId("custom-row").first().locator(".oui-chip");
    expect(await status.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(232, 244, 252)");
    const issue = page.getByTestId("custom-issue").first();
    expect(await issue.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(231, 243, 251)");
    expect(await issue.evaluate((el) => parseFloat(getComputedStyle(el).borderRadius))).toBeGreaterThan(12);
    const card = await page.getByTestId("custom-row").first().boundingBox();
    const main = await page.locator("main").boundingBox();
    expect(card && main && card.width > 280 && card.width < main.width * 0.7).toBeTruthy();
  });

  test("a fold card is full width and every rail destination is on screen", async ({ page }) => {
    await mockSupabase(page);
    // 829×690 is the opened Fold: 2176×1812 hardware pixels at 420dpi.
    // 904×2316 stays in the rail range and is tall, like a cover reported in raw pixels.
    const sizes: [string, number, number][] = [
      ["fold-open", 829, 690],
      ["cover-tall", 904, 2316],
    ];
    for (const [name, width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.goto("#/custom");
      await expect(page.getByTestId("custom-row")).toHaveCount(2);
      expect(await railProblems(page), name).toEqual([]);
      const card = await page.getByTestId("custom-row").first().boundingBox();
      const main = await page.locator("main").boundingBox();
      expect(card && main).toBeTruthy();
      if (width < 900) expect(card!.width).toBeGreaterThan(main!.width * 0.85);
    }
    await page.setViewportSize({ width: 829, height: 520 });
    await page.goto("#/custom");
    const rail = page.locator(".fold-rail");
    await rail.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const link = await rail.getByRole("link", { name: "Custom items" }).boundingBox();
    const railBox = await rail.boundingBox();
    expect(link && railBox).toBeTruthy();
    expect(link!.y).toBeGreaterThanOrEqual(railBox!.y - 1);
    expect(link!.y + link!.height).toBeLessThanOrEqual(railBox!.y + railBox!.height + 1);

    await page.setViewportSize({ width: 2176, height: 1812 });
    await page.goto("#/custom");
    const side = page.locator("aside");
    const sideLink = await side.getByRole("link", { name: "Custom items" }).boundingBox();
    const sideBox = await side.boundingBox();
    expect(sideLink && sideBox).toBeTruthy();
    expect(sideLink!.y).toBeGreaterThanOrEqual(sideBox!.y - 1);
    expect(sideLink!.y + sideLink!.height).toBeLessThanOrEqual(sideBox!.y + sideBox!.height + 1);
  });

  test("the cover and phone reach Custom items from More", async ({ page }) => {
    await mockSupabase(page);
    for (const [width, height] of [
      [452, 1158],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("#/custom");
      await expect(page.locator(".fold-rail")).toBeHidden();
      await page.getByRole("button", { name: "More" }).click();
      await expect(page.locator("[data-slot='sheet-content']").getByRole("link", { name: "Custom items" })).toBeVisible();
      await page.keyboard.press("Escape");
    }
  });

  test("screenshots", async ({ page }) => {
    await mockSupabase(page);
    const shots: [string, number, number, "light" | "dark"][] = [
      ["phone", 390, 844, "light"],
      ["phone", 390, 844, "dark"],
      ["fold", 829, 690, "light"],
      ["fold", 829, 690, "dark"],
      ["fold-open", 2176, 1812, "light"],
      ["fold-open", 2176, 1812, "dark"],
      ["cover", 904, 2316, "light"],
      ["cover", 904, 2316, "dark"],
      ["pda", 360, 720, "light"],
      ["pda", 360, 720, "dark"],
      ["desktop", 1280, 800, "light"],
      ["desktop", 1440, 900, "light"],
      ["desktop", 1920, 1080, "light"],
    ];
    for (const [name, width, height, scheme] of shots) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height });
      await page.goto("#/custom");
      await expect(page.getByText("Ideal Vent Supply").first()).toBeVisible();
      await page.screenshot({ path: `test-results/screens/custom-${name}-${scheme}.png`, animations: "disabled" });
    }
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/custom?receive=1");
    await expect(page.getByTestId("custom-receipt-form")).toBeVisible();
    await page.screenshot({ path: "test-results/screens/custom-form-light.png", animations: "disabled" });
    await page.setViewportSize({ width: 829, height: 690 });
    await page.goto("#/custom?issue=1");
    await expect(page.getByTestId("custom-issue-dialog")).toBeVisible();
    await page.screenshot({ path: "test-results/screens/custom-issue-light.png", animations: "disabled" });
  });

  test("issues a custom item to a job", async ({ page }) => {
    const mock = await mockSupabase(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("#/custom");
    await page.getByTestId("custom-issue").first().click();
    await page.getByTestId("custom-issue-job").fill("JB13037");
    await page.getByLabel("Taken by").click();
    await page.getByRole("option", { name: "Jack Li" }).click();
    await page.getByTestId("custom-issue-save").click();
    await expect.poll(() => mock.writes().some((line) => line.startsWith("PATCH custom_receipts"))).toBe(true);
  });
});
