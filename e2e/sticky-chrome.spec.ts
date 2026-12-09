import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

const CODES = Array.from({ length: 22 }, (_, index) => `CZ${String(index + 1).padStart(5, "0")}`);

/** Widths around the desktop breakpoint, plus the phone and opened-Fold widths that must stay as they are. */
const WIDTHS = [360, 412, 768, 829, 1000, 1023, 1024, 1040, 1100, 1280, 1440] as const;

async function starEverything(page: Page) {
  await mockSupabase(page);
  await page.route("**://*.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/app_settings") && route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "content-range": "0-0/1", "access-control-expose-headers": "content-range" },
        body: JSON.stringify([{ setting_key: "common_items", setting_value: JSON.stringify(CODES) }]),
      });
      return;
    }
    await route.fallback();
  });
}

/** Topmost node in the sticky band must be chrome, never a product or history row. */
async function chromeLeak(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector("header");
    if (!(header instanceof HTMLElement)) return { leaks: ["no header"], opaque: false, mask: "missing", position: "" };
    const bar = document.querySelector<HTMLElement>("[data-testid='sticky-toolbar']");
    const head = [...document.querySelectorAll("thead th")].find((el) => el.getBoundingClientRect().height > 8);
    const headerBox = header.getBoundingClientRect();
    const barBox = bar?.getBoundingClientRect();
    const headBox = head?.getBoundingClientRect();
    const coverBottom = Math.max(headerBox.bottom, barBox?.bottom ?? 0, headBox?.bottom ?? 0);
    const leaks: string[] = [];
    const xs = [headerBox.left + 28, (headerBox.left + headerBox.right) / 2, headerBox.right - 28];
    for (let y = 4; y < coverBottom - 2; y += 10) {
      for (const x of xs) {
        const el = document.elementFromPoint(x, y);
        const row = el?.closest("tbody tr, [data-testid='common-row'], [data-testid='catalogue-row'], [data-testid='movement-row']");
        if (row && !row.closest("thead")) leaks.push(`${Math.round(x)},${Math.round(y)}`);
      }
    }
    const paint = getComputedStyle(header).backgroundColor;
    const mask = document.querySelector(".app-frame-mask");
    return {
      leaks,
      opaque: paint === "rgb(255, 255, 255)" || paint === "rgb(246, 246, 248)",
      mask: mask ? getComputedStyle(mask).display : "missing",
      position: getComputedStyle(header).position,
      headerBottom: Math.round(headerBox.bottom),
      barTop: barBox && barBox.height > 8 ? Math.round(barBox.top) : null,
      barBottom: barBox && barBox.height > 8 ? Math.round(barBox.bottom) : null,
      headTop: headBox ? Math.round(headBox.top) : null,
    };
  });
}

test.describe("sticky chrome", () => {
  test.beforeEach(async ({ page }) => {
    await starEverything(page);
  });

  for (const width of WIDTHS) {
    test(`common ${width}px keeps rows under the sticky chrome`, async ({ page }) => {
      const height = width === 360 ? 720 : width === 412 ? 915 : width >= 1024 ? 640 : 760;
      await page.setViewportSize({ width, height });
      await page.goto("#/common");
      await page.waitForSelector("[data-testid='common-page']", { timeout: 20000 });
      await page.waitForTimeout(200);
      await page.evaluate(() => window.scrollTo(0, 480));
      await page.waitForTimeout(60);
      const report = await chromeLeak(page);
      expect(report.leaks, JSON.stringify(report)).toEqual([]);
      expect(report.opaque).toBe(true);
      if (width >= 1024) {
        expect(report.mask).toBe("block");
        expect(report.position).toBe("sticky");
        expect(report.headTop).not.toBeNull();
        expect(report.headTop!).toBeLessThanOrEqual(report.headerBottom + 2);
      } else {
        expect(report.mask).toBe("none");
        expect(report.position).toBe("fixed");
      }
    });
  }

  for (const width of [1024, 1100, 1440]) {
    for (const route of ["#/materials", "#/history"]) {
      test(`${route} ${width}px keeps rows under the sticky chrome`, async ({ page }) => {
        await page.setViewportSize({ width, height: 720 });
        await page.goto(route);
        await page.waitForSelector("header", { timeout: 20000 });
        await page.waitForTimeout(250);
        await page.evaluate(() => window.scrollTo(0, 420));
        await page.waitForTimeout(60);
        const report = await chromeLeak(page);
        expect(report.leaks, JSON.stringify(report)).toEqual([]);
        expect(report.mask).toBe("block");
        expect(report.opaque).toBe(true);
        if (report.barTop != null) expect(report.barTop).toBeLessThanOrEqual(report.headerBottom + 2);
        if (report.headTop != null && report.barBottom != null) expect(report.headTop).toBeLessThanOrEqual(report.barBottom + 2);
      });
    }
  }
});
