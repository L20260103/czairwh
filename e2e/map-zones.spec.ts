import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

test("Pipe Area, M, and G stack, and S4 sits left of S1", async ({ page }) => {
  await mockSupabase(page);
  for (const [width, height] of [
    [412, 915],
    [829, 690],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("#/map");
    const pipe = page.getByTestId("pipe-area");
    const m = page.locator("[data-bay='M']");
    const g = page.locator("[data-bay='G']");
    const s4 = page.locator("[data-bay='S4']");
    const s1 = page.locator("[data-bay='S1']");
    const exitLabel = await page.getByTestId("emergency-door").locator("span").boundingBox();
    const plan = await page.getByTestId("warehouse-plan").boundingBox();
    expect(exitLabel && plan).toBeTruthy();
    expect(exitLabel!.x).toBeGreaterThanOrEqual(plan!.x - 1);
    expect(exitLabel!.x + exitLabel!.width).toBeLessThanOrEqual(plan!.x + plan!.width + 1);
    await expect(pipe).toBeVisible();
    await expect(m).toBeVisible();
    await expect(g).toBeVisible();
    const boxes = {
      pipe: await pipe.boundingBox(),
      m: await m.boundingBox(),
      g: await g.boundingBox(),
      s4: await s4.boundingBox(),
      s1: await s1.boundingBox(),
    };
    expect(boxes.pipe && boxes.m && boxes.g && boxes.s4 && boxes.s1).toBeTruthy();
    expect(boxes.m!.y).toBeGreaterThanOrEqual(boxes.pipe!.y + boxes.pipe!.height - 4);
    expect(boxes.g!.y).toBeGreaterThanOrEqual(boxes.m!.y + boxes.m!.height - 4);
    expect(boxes.s4!.x + boxes.s4!.width).toBeLessThanOrEqual(boxes.s1!.x + 2);
    expect(Math.abs(boxes.s4!.height - boxes.s1!.height)).toBeLessThan(2);
    expect(Math.abs(boxes.m!.width - boxes.g!.width)).toBeLessThan(2);
    expect(Math.abs(boxes.m!.height - boxes.g!.height)).toBeLessThan(2);
    const name = width === 412 ? "phone" : width === 829 ? "fold" : "desktop";
    if (width === 412) {
      await page.evaluate(() => {
        const plan = document.querySelector("[data-testid='warehouse-plan']");
        if (plan instanceof HTMLElement) plan.scrollLeft = 0;
      });
      await page.screenshot({ path: "test-results/screens/map-exit-phone.png", animations: "disabled" });
    }
    if (width === 829) await page.screenshot({ path: "test-results/screens/map-exit-fold.png", animations: "disabled" });
    await m.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/screens/map-m-${name}.png`, animations: "disabled" });
    await s4.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/screens/map-s4-${name}.png`, animations: "disabled" });
  }
});
