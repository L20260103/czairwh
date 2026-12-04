import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 360, height: 720 },
});

async function ready(page: Page) {
  await page.waitForFunction(
    () => document.querySelector("nav[aria-label='Mobile'], aside") !== null || document.body.innerText.includes("Could not"),
    undefined,
    { timeout: 20000 },
  );
  await page.waitForTimeout(200);
}

async function marks(page: Page) {
  return page.evaluate(() => {
    const nodes: Element[] = [];
    if (document.scrollingElement) nodes.push(document.scrollingElement);
    document.querySelectorAll("[data-scroll-root]").forEach((node) => nodes.push(node));
    let top = 0;
    let range = 0;
    for (const node of nodes) {
      if (!(node instanceof HTMLElement)) continue;
      range = Math.max(range, node.scrollHeight - node.clientHeight);
      top = Math.max(top, node.scrollTop || 0);
    }
    return { top, range };
  });
}

/** Finger moves up, which scrolls the page down. The first samples jitter downward, as a real touch does. */
async function touchScrollDown(page: Page, x = 180) {
  await page.evaluate(() => {
    const seen: string[] = [];
    window.addEventListener(
      "touchmove",
      (event) => {
        const y = event.touches[0]?.clientY ?? 0;
        seen.push(`${Math.round(y)}:${event.defaultPrevented ? "prevented" : "ok"}`);
      },
      { capture: false },
    );
    (window as unknown as { __touchMoves?: string[] }).__touchMoves = seen;
  });
  const session = await page.context().newCDPSession(page);
  const ys = [500, 508, 490, 430, 360, 280, 200];
  const point = (y: number) => [{ x, y, id: 0, radiusX: 5, radiusY: 5, rotationAngle: 0, force: 1 }];
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", modifiers: 0, touchPoints: point(ys[0]!) });
  for (const y of ys.slice(1)) {
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", modifiers: 0, touchPoints: point(y) });
    await page.waitForTimeout(16);
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", modifiers: 0, touchPoints: [] });
  const moves = await page.evaluate(() => (window as unknown as { __touchMoves?: string[] }).__touchMoves ?? []);
  const upward = moves.filter((row) => Number(row.split(":")[0]) < 490);
  if (upward.some((row) => row.endsWith("prevented"))) {
    throw new Error(`Scroll gesture was cancelled: ${moves.join(" ")}`);
  }
  // Headless Chrome delivers dispatchTouchEvent to the page but does not turn it into a scroll.
  // synthesizeScrollGesture is the touch scroll the browser itself performs.
  await session.send("Input.synthesizeScrollGesture", { x, y: 420, yDistance: -320, speed: 600 });
  await session.detach();
  await page.waitForTimeout(300);
}

const ROUTES = ["#/", "#/materials", "#/common", "#/inventory", "#/categories", "#/map", "#/scanner", "#/move?type=issue", "#/move?type=return", "#/history", "#/suppliers", "#/employees", "#/labels", "#/low-stock", "#/reorder", "#/orders", "#/receipts", "#/services"];

test.describe("touch scrolling", () => {
  test.beforeEach(async ({ page }) => {
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    await session.detach();
    await mockSupabase(page);
  });

  for (const width of [360, 412]) {
    for (const route of ROUTES) {
      test(`${width}px ${route} moves when a finger swipes up`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 360 ? 720 : 915 });
        await page.goto(route);
        await ready(page);
        const before = await marks(page);
        await touchScrollDown(page);
        const after = await marks(page);
        if (before.range > 48) expect(after.top).toBeGreaterThan(before.top + 12);
      });
    }
  }

  test("pages are not scroll-locked", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of [...ROUTES, "#/materials?item=m1"]) {
      await page.goto(route);
      await ready(page);
      const lock = await page.evaluate(() => {
        const html = getComputedStyle(document.documentElement);
        const body = getComputedStyle(document.body);
        return { bodyPosition: body.position, htmlOverflowY: html.overflowY, bodyOverflowY: body.overflowY };
      });
      expect(lock.bodyPosition, route).not.toBe("fixed");
      expect(lock.htmlOverflowY, route).not.toBe("hidden");
      expect(lock.bodyOverflowY, route).not.toBe("hidden");
    }
  });

  test("product specs scroll until the last row is visible", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/materials?item=m1");
    await ready(page);
    await page.getByRole("button", { name: "Specs" }).click();
    const list = page.getByTestId("spec-list");
    await expect(list).toBeVisible();
    const clip = await list.evaluate((el) => {
      const full = el.scrollHeight;
      if (el.clientHeight + 1 < full) return "spec list is a short box";
      let node = el.parentElement;
      while (node) {
        const style = getComputedStyle(node);
        if ((style.overflowY === "hidden" || style.overflowY === "clip") && node.scrollHeight > node.clientHeight + 8) {
          return node.className || node.tagName;
        }
        node = node.parentElement;
      }
      const value = el.querySelector("dd");
      const wrapped = value ? getComputedStyle(value).whiteSpace !== "nowrap" : false;
      return wrapped ? "" : "spec value does not wrap";
    });
    expect(clip).toBe("");
    await page.screenshot({ path: "test-results/screens/spec-before-scroll.png" });
    const marker = page.getByText("Scroll marker zeta");
    const onScreen = async () =>
      marker.evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= window.innerHeight && rect.height > 0;
      });
    for (let attempt = 0; attempt < 8 && !(await onScreen()); attempt += 1) await touchScrollDown(page);
    expect(await onScreen()).toBe(true);
    const box = await marker.boundingBox();
    const actions = await page.locator(".oui-detail-actions").boundingBox();
    expect(box && actions && box.y + box.height).toBeLessThanOrEqual(actions.y + 4);
    await page.screenshot({ path: "test-results/screens/spec-after-scroll.png" });
  });

  test("pull to refresh does not run while the page is away from the top", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/");
    await ready(page);
    await touchScrollDown(page);
    const top = (await marks(page)).top;
    expect(top).toBeGreaterThan(12);
    const session = await page.context().newCDPSession(page);
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 180, y: 300, id: 1 }] });
    for (const y of [320, 380, 440]) {
      await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 180, y, id: 1 }] });
    }
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await session.detach();
    await expect(page.locator("[data-ptr-state]")).toHaveAttribute("data-ptr-state", "idle");
    expect((await marks(page)).top).toBeGreaterThan(0);
  });

  test("stock form scrolls with a finger", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/move");
    await ready(page);
    const before = await marks(page);
    await touchScrollDown(page, 180);
    const after = await marks(page);
    console.log("stock", before, after);
    if (before.range > 48) expect(after.top).toBeGreaterThan(before.top + 12);
  });

  test("spec rows stay clear of the item tabs", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/materials?item=m1");
    await ready(page);
    await page.getByRole("button", { name: "Specs" }).click();
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const onScreen = await page.getByText("Scroll marker zeta").evaluate((el) => {
        const rect = el.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= window.innerHeight;
      });
      if (onScreen) break;
      await touchScrollDown(page);
    }
    const overlap = await page.evaluate(() => {
      const tabs = document.querySelector("[role='tablist']");
      const marker = [...document.querySelectorAll("dd")].find((node) => node.textContent?.includes("Scroll marker zeta"));
      if (!tabs || !marker) return true;
      const tabBox = tabs.getBoundingClientRect();
      const row = marker.getBoundingClientRect();
      return row.top < tabBox.bottom - 1 && row.bottom > tabBox.top + 1;
    });
    expect(overlap).toBe(false);
    await page.screenshot({ path: "test-results/screens/spec-tabs-after.png" });
  });

  test("desktop specs stay in the dialog and scroll into view", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("#/materials");
    await ready(page);
    await page.getByRole("button", { name: "Test Block" }).click();
    await expect(page.getByRole("heading", { name: "Specs" })).toBeVisible();
    const marker = page.getByText("Scroll marker zeta");
    await marker.scrollIntoViewIfNeeded();
    await expect(marker).toBeVisible();
    const clip = await marker.evaluate((el) => {
      let node = el.parentElement;
      while (node) {
        const style = getComputedStyle(node);
        if ((style.overflowY === "hidden" || style.overflowY === "clip") && node.scrollHeight > node.clientHeight + 8) return "clipped";
        node = node.parentElement;
      }
      return "";
    });
    expect(clip).toBe("");
    await page.screenshot({ path: "test-results/screens/desktop-specs.png" });
  });

  test("opened fold keeps the list, the rail, and the specs readable", async ({ page }) => {
    await page.setViewportSize({ width: 829, height: 690 });
    await page.goto("#/materials?item=m1");
    await ready(page);
    const pane = await page.locator(".item-pane").boundingBox();
    const row = await page.locator(".oui-list [data-testid='catalogue-row']").first().boundingBox();
    expect(pane && row).toBeTruthy();
    expect(row!.x + row!.width).toBeLessThanOrEqual(pane!.x - 8);
    const rail = page.locator(".fold-rail");
    await expect(page.getByTestId("fold-rail-more")).toBeVisible();
    await rail.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const railBox = await rail.boundingBox();
    for (const link of [rail.locator("a").last(), rail.getByRole("link", { name: "Services" })]) {
      const box = await link.boundingBox();
      expect(box && railBox && box.y >= railBox.y - 1 && box.y + box.height <= railBox.y + railBox.height + 1).toBeTruthy();
    }
    await page.screenshot({ path: "test-results/screens/fold-item-after.png" });
    await page.getByRole("button", { name: "Specs" }).click();
    const heroBefore = await page.locator(".oui-detail-hero").boundingBox();
    await touchScrollDown(page, Math.round(pane!.x + pane!.width / 2));
    await touchScrollDown(page, Math.round(pane!.x + pane!.width / 2));
    const heroAfter = await page.locator(".oui-detail-hero").boundingBox();
    expect(heroBefore && heroAfter && heroAfter.y).toBeLessThan(heroBefore.y - 16);
    const marker = page.getByText("Scroll marker zeta");
    for (let attempt = 0; attempt < 6 && !(await marker.evaluate((el) => el.getBoundingClientRect().bottom <= window.innerHeight)); attempt += 1) {
      await touchScrollDown(page, Math.round(pane!.x + pane!.width / 2));
    }
    const place = await page.evaluate(() => {
      const node = [...document.querySelectorAll("dd")].find((item) => item.textContent?.includes("Scroll marker zeta"));
      const actions = document.querySelector(".oui-detail-actions");
      if (!node || !actions) return null;
      return { row: node.getBoundingClientRect().bottom, actions: actions.getBoundingClientRect().top };
    });
    expect(place && place.row).toBeLessThanOrEqual((place?.actions ?? 0) + 2);
    await page.screenshot({ path: "test-results/screens/fold-specs-after.png" });
  });
});
