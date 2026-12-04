import { mkdirSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

const shots = "/opt/cursor/artifacts";

function saveShot(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  return page.screenshot({ path: `${shots}/${name}.png` });
}

async function placement(page: Page) {
  return page.evaluate(() => {
    const button = document.querySelector("[data-testid='catalogue-more']");
    const cards = [...document.querySelectorAll(".oui-swipe")];
    const last = cards.at(-1);
    const dock = document.querySelector("[data-testid='phone-chrome']");
    const top = document.querySelector("[data-testid='scroll-top']");
    if (!(last instanceof HTMLElement) || !(dock instanceof HTMLElement)) return { ok: false, reason: "missing" };
    const card = last.getBoundingClientRect();
    const dockBox = dock.getBoundingClientRect();
    const topBox = top instanceof HTMLElement ? top.getBoundingClientRect() : null;
    const visible = cards.filter((node) => {
      const box = node.getBoundingClientRect();
      return box.bottom > 80 && box.top < window.innerHeight - 20;
    });
    const edge = visible.every((node) => {
      const box = node.getBoundingClientRect();
      return box.left >= 8 && box.right <= window.innerWidth - 8;
    });
    const text = last.textContent ?? "";
    const priced = text.includes("Price (ex GST)") && text.includes("Alpha Supply") && text.includes("inc GST");
    if (!(button instanceof HTMLElement)) {
      const clearDock = card.bottom <= dockBox.top - 8;
      const clearTop = !topBox || card.bottom <= topBox.top - 4;
      return { ok: clearDock && clearTop && edge && text.includes("CZ90040"), reason: `end ${clearDock} ${clearTop} ${edge}` };
    }
    const more = button.getBoundingClientRect();
    const overlap = more.top < card.bottom - 1;
    const clearDock = more.bottom <= dockBox.top - 8;
    const clearTop = !topBox || more.bottom <= topBox.top - 4;
    const tail = text.includes("3/8 28") || text.includes("3/8 27");
    return {
      ok: !overlap && clearDock && clearTop && priced && tail && edge,
      reason: `overlap ${overlap} dock ${clearDock} top ${clearTop} priced ${priced} tail ${tail} edge ${edge} gap ${Math.round(more.top - card.bottom)}`,
    };
  });
}

test("tall priced product cards scroll clear of Load more", async ({ page }) => {
  await mockSupabase(page, { extraMaterials: 40, delayOffsetMs: 4000 });
  const sizes = [
    [412, 915, "products-412"],
    [690, 1000, "products-690"],
  ] as const;
  for (const [width, height, prefix] of sizes) {
    await page.goto("about:blank");
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("#/materials");
    await expect(page.locator(".virtual-list [data-testid='catalogue-row']").first()).toBeVisible();
    let pageOne = { ok: false, reason: "not ready" };
    for (let attempt = 0; attempt < 25; attempt += 1) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(120);
      pageOne = await placement(page);
      if (pageOne.ok) break;
    }
    expect(pageOne.ok, `${width}x${height} ${pageOne.reason}`).toBe(true);
    await saveShot(page, `${prefix}-load-more`);

    await expect(page.locator(".virtual-list").getByText("CZ90029")).toBeAttached({ timeout: 10000 });
    await page.evaluate(() => {
      const node = [...document.querySelectorAll(".oui-swipe")].find((card) => card.textContent?.includes("CZ90029"));
      node?.scrollIntoView({ block: "start" });
      window.scrollBy(0, -140);
    });
    await expect(page.locator(".virtual-list").getByText("CZ90029")).toBeVisible();
    await saveShot(page, `${prefix}-page2`);

    let end = { ok: false, reason: "not at end" };
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(100);
      end = await placement(page);
      if (end.ok) break;
    }
    expect(end.ok, `${width}x${height} end ${end.reason}`).toBe(true);
    await saveShot(page, `${prefix}-bottom`);
  }
});

test("desktop products page to the next page without a floating Load more", async ({ page }) => {
  await mockSupabase(page, { extraMaterials: 40 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("#/materials");
  await expect(page.getByRole("heading", { name: "Products" })).toBeVisible();
  await expect(page.getByTestId("catalogue-more")).toHaveCount(0);
  await page.getByTestId("catalogue-next").click();
  await expect(page.getByRole("table", { name: "Products" }).getByText("CZ90029")).toBeVisible();
});
