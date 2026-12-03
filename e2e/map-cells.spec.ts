import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

test("G, H, and M have level 4, and K level 2 is one wide cell", async ({ page }) => {
  await mockSupabase(page);
  for (const [width, height, name] of [
    [390, 844, "phone"],
    [829, 690, "fold"],
    [1440, 900, "desktop"],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("#/map?loc=K1-2");
    const pipe = page.locator("[data-location-cell='K1-2+K2-2']");
    const k11 = page.locator("[data-location-cell='K1-1']");
    await expect(pipe).toBeVisible();
    await expect(pipe).toContainText("K1-2 + K2-2 · 100mm black pipe");
    await expect(pipe).toContainText("3 rolls, not in stock");
    await expect(page.locator("[data-location-cell='K1-2']")).toHaveCount(0);
    await expect(page.locator("[data-location-cell='K2-2']")).toHaveCount(0);
    await expect(k11).toBeVisible();
    const pipeBox = await pipe.boundingBox();
    const singleBox = await k11.boundingBox();
    expect(pipeBox && singleBox && pipeBox.width).toBeGreaterThan(singleBox.width * 1.6);
    await page.screenshot({ path: `test-results/screens/map-k-pipe-${name}.png`, animations: "disabled" });

    await page.goto("#/map?loc=G1-4");
    await expect(page.locator("[data-location-cell='G1-4']")).toBeVisible();
    await expect(page.locator("[data-location-cell='G2-4']")).toBeVisible();
    await expect(page.locator("[data-location-cell='G1-3']")).toBeVisible();
    await page.screenshot({ path: `test-results/screens/map-g-level4-${name}.png`, animations: "disabled" });

    await page.goto("#/map?loc=H2-4");
    await expect(page.locator("[data-location-cell='H1-4']")).toBeVisible();
    await expect(page.locator("[data-location-cell='H2-4']")).toBeVisible();

    await page.goto("#/map?loc=M1-4");
    await expect(page.locator("[data-location-cell='M1-4']")).toBeVisible();
    await expect(page.locator("[data-location-cell='M2-4']")).toBeVisible();
    await page.screenshot({ path: `test-results/screens/map-m-level4-${name}.png`, animations: "disabled" });

    await page.goto("#/map?loc=L1-1");
    const electrical = page.locator("[data-location-cell='L1-1']");
    await expect(electrical).toContainText("Profix electrical materials · not in stock");
    await page.screenshot({ path: `test-results/screens/map-l-note-${name}.png`, animations: "disabled" });
  }
});
