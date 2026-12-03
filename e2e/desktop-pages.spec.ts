import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

const WIDTHS = [
  [1280, 800],
  [1440, 900],
  [1920, 1080],
  [1024, 768],
] as const;

const ROUTES = [
  "#/",
  "#/common",
  "#/inventory",
  "#/map",
  "#/move",
  "#/history",
  "#/reorder",
  "#/low-stock",
  "#/materials",
  "#/suppliers",
  "#/categories",
  "#/employees",
  "#/labels",
  "#/scanner",
  "#/orders",
  "#/services",
  "#/receipts",
  "#/tools",
];

async function ready(page: import("@playwright/test").Page) {
  await page.waitForSelector("header, aside", { timeout: 20000 });
  await page.waitForTimeout(150);
}

async function layout(page: import("@playwright/test").Page) {
  return page.evaluate(() => {
    const bar = document.querySelector<HTMLElement>("[data-testid='sticky-toolbar']");
    const next = bar?.nextElementSibling;
    const barBox = bar?.getBoundingClientRect();
    const nextBox = next?.getBoundingClientRect();
    const main = document.querySelector("main");
    const straddling = [...document.querySelectorAll("main p, main h1, main h2, main h3, main td, main th, main li, main button, main label")].filter((node) => {
      if (!(node instanceof HTMLElement) || bar?.contains(node) || !main?.contains(node)) return false;
      const box = node.getBoundingClientRect();
      if (box.height < 8 || box.width < 8) return false;
      return box.top < (barBox?.bottom ?? 0) - 1 && box.bottom > (barBox?.bottom ?? 0) + 1;
    }).length;
    const wideTable = [...document.querySelectorAll("[data-slot='table-container']")].some((node) => {
      return node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX !== "auto" && getComputedStyle(node).overflowX !== "scroll";
    });
    return {
      gap: barBox && nextBox ? Math.round(nextBox.top - barBox.bottom) : null,
      straddling,
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      wideTable,
      opaque: bar ? getComputedStyle(bar).backgroundColor : null,
    };
  });
}

test.describe("desktop pages", () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
  });

  for (const [width, height] of WIDTHS) {
    for (const route of ROUTES) {
      test(`${width}x${height} ${route} keeps text below sticky bars`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(route);
        await ready(page);
        const atLoad = await layout(page);
        if (atLoad.gap !== null) expect(atLoad.gap).toBeGreaterThanOrEqual(0);
        expect(atLoad.straddling).toBe(0);
        expect(atLoad.pageOverflow).toBeLessThanOrEqual(1);
        expect(atLoad.wideTable).toBe(false);
        await page.evaluate(() => window.scrollTo(0, 240));
        await page.waitForTimeout(50);
        const scrolled = await layout(page);
        expect(scrolled.pageOverflow).toBeLessThanOrEqual(1);
        if (scrolled.opaque) expect(scrolled.opaque).not.toBe("rgba(0, 0, 0, 0)");
        if (route === "#/inventory" && width === 1440) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: "test-results/screens/desktop-inventory-after.png" });
        }
        if (route === "#/map" && width === 1440) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: "test-results/screens/desktop-map-after.png" });
        }
      });
    }
  }
});
