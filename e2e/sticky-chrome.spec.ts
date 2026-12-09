import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

const WIDTHS = [1024, 1280, 1440, 390, 360] as const;
const SCHEMES = ["light", "dark"] as const;

/** Every screen that can scroll a row under the top bar, including detail screens. */
const ROUTES = [
  "#/",
  "#/common",
  "#/inventory",
  "#/map",
  "#/move",
  "#/move?type=issue",
  "#/history",
  "#/reorder",
  "#/low-stock",
  "#/materials",
  "#/materials?item=m1",
  "#/suppliers",
  "#/suppliers/s1",
  "#/categories",
  "#/employees",
  "#/scanner",
  "#/orders",
  "#/services",
  "#/tools",
];

const ROW = "tbody tr, [data-testid='common-row'], [data-testid='catalogue-row'], [data-testid='movement-row'], [data-testid='category-row'], .order-card, [data-employee-row]";

async function ready(page: Page) {
  await mockSupabase(page);
  await page.route("**://*.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/app_settings") && route.request().method() === "GET") {
      const codes = Array.from({ length: 22 }, (_, index) => `CZ${String(index + 1).padStart(5, "0")}`);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "content-range": "0-0/1", "access-control-expose-headers": "content-range" },
        body: JSON.stringify([{ setting_key: "common_items", setting_value: JSON.stringify(codes) }]),
      });
      return;
    }
    await route.fallback();
  });
}

/** A row is the topmost pixel inside the sticky stack, or a column title covers a visible row. */
async function stickyReport(page: Page) {
  return page.evaluate((rowSelector) => {
    function opaque(color: string) {
      const match = color.match(/rgba?\(([^)]+)\)/);
      if (!match) return false;
      const parts = match[1].split(",").map((part) => part.trim());
      if (parts.length < 3) return false;
      return parts.length === 3 || Number(parts[3]) >= 0.99;
    }
    const header = document.querySelector("header");
    const bar = document.querySelector<HTMLElement>("[data-testid='sticky-toolbar']");
    const head = [...document.querySelectorAll("thead th")].find((el) => {
      const box = el.getBoundingClientRect();
      return box.height > 8 && box.bottom > 0 && box.top < window.innerHeight;
    });
    const headerBox = header instanceof HTMLElement ? header.getBoundingClientRect() : null;
    const barBox = bar?.getBoundingClientRect();
    const headBox = head?.getBoundingClientRect();
    const layers = [headerBox, barBox && barBox.height > 8 && barBox.bottom > 0 && barBox.top < window.innerHeight ? barBox : null, headBox].filter(
      (box): box is DOMRect => !!box && box.height > 8 && box.width > 20,
    );
    const leaks: string[] = [];
    for (const box of layers) {
      const top = Math.max(2, box.top + 2);
      const bottom = Math.min(window.innerHeight - 2, box.bottom - 2);
      if (bottom <= top) continue;
      const xs = [box.left + 20, (box.left + box.right) / 2, box.right - 20];
      for (let y = top; y < bottom; y += 8) {
        for (const x of xs) {
          if (x < 0 || x > window.innerWidth) continue;
          const el = document.elementFromPoint(x, y);
          const row = el?.closest(rowSelector);
          if (row && !row.closest("thead")) leaks.push(`${Math.round(x)},${Math.round(y)}`);
        }
      }
    }
    const chromeBottom = Math.max(headerBox?.bottom ?? 0, barBox && barBox.top >= -2 ? barBox.bottom : 0);
    const headPushed = [...document.querySelectorAll("table")].some((table) => {
      const th = table.querySelector("thead th");
      const row = table.querySelector("tbody tr");
      if (!th || !row) return false;
      const thBox = th.getBoundingClientRect();
      const rowBox = row.getBoundingClientRect();
      return thBox.top > chromeBottom + 8 && rowBox.top < thBox.top - 1 && rowBox.bottom > thBox.top + 4;
    });
    const card = document.querySelector(".app-inset-list");
    const line = document.querySelector(".catalogue-phone-line");
    const qty = line?.querySelector(".catalogue-phone-qty") ?? document.querySelector(".app-phone-qty");
    const cardBox = card?.getBoundingClientRect();
    const qtyBox = qty?.getBoundingClientRect();
    const mask = document.querySelector(".app-frame-mask");
    return {
      leaks,
      headerOpaque: header instanceof HTMLElement ? opaque(getComputedStyle(header).backgroundColor) : false,
      headerBg: header instanceof HTMLElement ? getComputedStyle(header).backgroundColor : "",
      barOpaque: bar && barBox && barBox.height > 8 && barBox.top >= -2 ? opaque(getComputedStyle(bar).backgroundColor) : true,
      barStuck:
        !bar || getComputedStyle(bar).position !== "sticky" || !barBox || barBox.top < -2
          ? true
          : !headerBox || barBox.top <= headerBox.bottom + 2,
      headPushed,
      position: header instanceof HTMLElement ? getComputedStyle(header).position : "",
      mask: mask ? getComputedStyle(mask).display : "missing",
      scrollY: Math.round(window.scrollY),
      cardL: cardBox && cardBox.width > 8 ? Math.round(cardBox.left) : null,
      cardR: cardBox && cardBox.width > 8 ? Math.round(cardBox.right) : null,
      qtyR: qtyBox && qtyBox.width > 0 ? Math.round(qtyBox.right) : null,
      width: window.innerWidth,
    };
  }, ROW);
}

test.describe("sticky stack", () => {
  test.beforeEach(async ({ page }) => {
    await ready(page);
  });

  for (const scheme of SCHEMES) {
    for (const width of WIDTHS) {
      test(`${scheme} ${width}px keeps every route under the sticky stack`, async ({ page }) => {
        const height = width >= 1024 ? 800 : width === 360 ? 640 : 844;
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme: scheme });
        for (const route of ROUTES) {
          await page.goto(route);
          await page.waitForFunction(() => document.querySelector("header") !== null, undefined, { timeout: 20000 });
          await page.waitForTimeout(150);
          await page.evaluate(() => {
            document.querySelector("[data-sticky-spacer]")?.remove();
            const spacer = document.createElement("div");
            spacer.setAttribute("data-sticky-spacer", "");
            spacer.style.height = "1600px";
            document.querySelector("main")?.appendChild(spacer);
            window.scrollTo(0, 720);
          });
          await page.waitForTimeout(60);
          const report = await stickyReport(page);
          expect(report.leaks, `${route} ${JSON.stringify(report)}`).toEqual([]);
          expect(report.headerOpaque, `${route} header ${report.headerBg}`).toBe(true);
          expect(report.barOpaque, route).toBe(true);
          expect(report.barStuck, route).toBe(true);
          expect(report.headPushed, route).toBe(false);
          if (width >= 1024) {
            expect(report.mask, route).toBe("block");
            expect(report.position, route).toBe("sticky");
            if (scheme === "light") expect(["rgb(255, 255, 255)", "rgb(246, 246, 248)"]).toContain(report.headerBg);
          } else {
            expect(report.mask, route).toBe("none");
            expect(report.position, route).toBe("fixed");
            if (report.cardL != null) {
              expect(report.cardL, route).toBeGreaterThanOrEqual(8);
              expect(report.cardR!, route).toBeLessThanOrEqual(report.width - 8);
            }
            if (report.qtyR != null && report.cardR != null) {
              expect(report.qtyR, route).toBeLessThanOrEqual(report.cardR - 8);
            }
          }
        }
      });
    }
  }
});
