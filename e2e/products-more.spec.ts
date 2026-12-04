import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

test("the product list scrolls to Load more and it is not covering a card", async ({ page }) => {
  await mockSupabase(page, { extraMaterials: 40 });
  const sizes = [
    [412, 915],
    [690, 1000],
    [390, 844],
  ] as const;
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("#/materials");
    await expect(page.locator(".virtual-list [data-testid='catalogue-row']").first()).toBeVisible();
    const before = Number(await page.locator(".virtual-list").getAttribute("data-rows"));
    const more = page.getByTestId("catalogue-more");
    if (await more.count()) {
      const placed = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const button = document.querySelector("[data-testid='catalogue-more']");
        const cards = [...document.querySelectorAll(".oui-swipe")];
        const card = cards.at(-1);
        const dock = document.querySelector("[data-testid='phone-chrome']");
        const top = document.querySelector("[data-testid='scroll-top']");
        const first = cards[0]?.getBoundingClientRect();
        if (!(button instanceof HTMLElement) || !(card instanceof HTMLElement) || !(dock instanceof HTMLElement) || !first) {
          return { ok: false, reason: "missing" };
        }
        const moreBox = button.getBoundingClientRect();
        const cardBox = card.getBoundingClientRect();
        const dockBox = dock.getBoundingClientRect();
        const clearOfCard = moreBox.top >= cardBox.bottom - 1;
        const clearOfDock = moreBox.bottom <= dockBox.top - 4;
        const topBox = top instanceof HTMLElement ? top.getBoundingClientRect() : null;
        const clearOfTop = !topBox || moreBox.bottom <= topBox.top || moreBox.top >= topBox.bottom || moreBox.right <= topBox.left || moreBox.left >= topBox.right;
        const onScreen = first.left >= 8 && first.right <= window.innerWidth - 8;
        return { ok: clearOfCard && clearOfDock && clearOfTop && onScreen, reason: `${clearOfCard} ${clearOfDock} ${clearOfTop} ${onScreen}` };
      });
      expect(placed.ok, `${width}x${height} ${placed.reason}`).toBe(true);
      const box = await more.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect.poll(async () => Number(await page.locator(".virtual-list").getAttribute("data-rows"))).toBeGreaterThan(before);
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const end = await page.evaluate(() => {
      const cards = [...document.querySelectorAll(".oui-swipe")];
      const card = cards.at(-1);
      const dock = document.querySelector("[data-testid='phone-chrome']");
      const first = cards[0]?.getBoundingClientRect();
      if (!(card instanceof HTMLElement) || !(dock instanceof HTMLElement) || !first) return { ok: false, reason: "missing" };
      const cardBox = card.getBoundingClientRect();
      const dockBox = dock.getBoundingClientRect();
      return {
        ok: cardBox.bottom <= dockBox.top - 4 && first.left >= 8 && first.right <= window.innerWidth - 8,
        reason: `${Math.round(cardBox.bottom)} ${Math.round(dockBox.top)} ${Math.round(first.left)}`,
      };
    });
    expect(end.ok, `${width}x${height} ${end.reason}`).toBe(true);
    await expect(page.locator(".virtual-list").getByText("Extra product 40")).toBeVisible();
  }
});

test("desktop products page to the next page without a floating Load more", async ({ page }) => {
  await mockSupabase(page, { extraMaterials: 40 });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("#/materials");
  await expect(page.getByRole("heading", { name: "Products" })).toBeVisible();
  await expect(page.getByTestId("catalogue-more")).toHaveCount(0);
  await page.getByTestId("catalogue-next").click();
  await expect(page.getByRole("table", { name: "Products" }).getByText("Extra product 29")).toBeVisible();
});
