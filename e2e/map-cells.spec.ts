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

    await page.goto("#/map?loc=L1-3");
    const grilles = page.locator("[data-location-cell='L1-3+L2-3']");
    const l12 = page.locator("[data-location-cell='L1-2']");
    await expect(grilles).toBeVisible();
    await expect(grilles).toContainText("L1-3 + L2-3 · Grilles");
    await expect(grilles).toContainText("Grilles for PO14391, PO13164, PO13290, PO13859, PO14320, PO10557");
    await expect(page.locator("[data-location-cell='L1-3']")).toHaveCount(0);
    await expect(page.locator("[data-location-cell='L2-3']")).toHaveCount(0);
    await expect(l12).toBeVisible();
    const grilleBox = await grilles.boundingBox();
    const l12Box = await l12.boundingBox();
    expect(grilleBox && l12Box && grilleBox.width).toBeGreaterThan(l12Box.width * 1.6);
    if (name === "phone") await page.screenshot({ path: "test-results/screens/map-l-grilles-phone.png", animations: "disabled" });
    if (name === "fold") await page.screenshot({ path: "test-results/screens/map-l-grilles-fold.png", animations: "disabled" });
  }

  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto("#/map?loc=L1-3");
  await expect(page.locator("[data-location-cell='L1-3+L2-3']")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/map-l-grilles-phone-412.png", animations: "disabled" });
  await page.goto("#/map?loc=K1-3");
  const daikin = page.locator("[data-location-cell='K1-3']");
  await expect(daikin).toContainText("K1-3");
  await expect(daikin).toContainText("2 x Daikin FBA85BVMA");
  await expect(page.locator("[data-location-cell='K2-3']")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/map-k13-phone-412.png", animations: "disabled" });
  await page.setViewportSize({ width: 829, height: 690 });
  await page.goto("#/map");
  const closeBay = page.getByRole("button", { name: "Close" });
  if (await closeBay.count()) await closeBay.first().click();
  await expect(page.getByTestId("bay-sheet")).toHaveCount(0);
  await expect(page.getByTestId("emergency-door")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/map-exit-fold.png", animations: "disabled" });
});
