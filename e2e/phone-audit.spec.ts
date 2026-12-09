import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

const SIZES = [
  { name: "pda", width: 360, height: 720 },
  { name: "fold-cover", width: 344, height: 882 },
  { name: "pro", width: 402, height: 874 },
  { name: "promax", width: 440, height: 956 },
  { name: "fold-open", width: 884, height: 1104 },
];

const ROUTES = ["#/", "#/common", "#/inventory", "#/materials", "#/map", "#/move", "#/history", "#/reorder", "#/low-stock", "#/labels", "#/suppliers", "#/categories", "#/employees", "#/scanner", "#/orders", "#/receipts", "#/services", "#/tools"];

async function ready(page: Page) {
  await page.waitForFunction(
    () => document.querySelector("nav[aria-label='Mobile'], aside") !== null || document.body.innerText.includes("Could not"),
    undefined,
    { timeout: 20000 },
  );
  await page.waitForTimeout(250);
}

async function assertNoHorizontalOverflow(page: Page) {
  const box = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(box.scroll).toBeLessThanOrEqual(box.client + 1);
}

test.describe("phone layout and functions", () => {
  test.beforeEach(async ({ page }) => {
    await mockSupabase(page);
  });

  for (const scheme of ["light", "dark"] as const) {
    for (const size of SIZES) {
      test(`${scheme} ${size.name} has no horizontal overflow on every route`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.setViewportSize({ width: size.width, height: size.height });
        for (const route of ROUTES) {
          await page.goto(route);
          await ready(page);
          await assertNoHorizontalOverflow(page);
          await page.screenshot({ path: `test-results/screens/${scheme}-${size.name}-${route.replace(/[#/]/g, "") || "home"}.png`, fullPage: false });
        }
      });
    }
  }

  test("edit material is a full-screen phone page", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/materials");
    await ready(page);
    await page.getByRole("heading", { name: "Test Block" }).click();
    await page.getByRole("button", { name: "Edit material" }).click();
    const dialog = page.locator("[data-slot='dialog-content']");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeLessThanOrEqual(2);
    expect(box!.y).toBeLessThanOrEqual(2);
    expect(box!.width).toBeGreaterThanOrEqual(350);
    expect(box!.height).toBeGreaterThanOrEqual(700);
    await expect(page.getByRole("button", { name: "Save material" })).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.screenshot({ path: "test-results/screens/edit-material-360.png" });
  });

  test("the first product card starts below the search block", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto("#/materials");
    await ready(page);
    const search = page.getByLabel("Scan or search products");
    const card = page.locator("[data-testid='catalogue-row']:visible").first();
    await expect(card).toBeVisible();
    const searchBox = await search.boundingBox();
    const cardBox = await card.boundingBox();
    expect(searchBox && cardBox && cardBox.y).toBeGreaterThanOrEqual((searchBox?.y ?? 0) + (searchBox?.height ?? 0) - 1);
    await page.screenshot({ path: "test-results/screens/products-402.png" });
  });

  test("issue without a job stays on the form and does not post", async ({ page }) => {
    const posts: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("stock_movements")) posts.push(request.url());
    });
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/move?type=issue");
    await ready(page);
    await page.getByLabel("Scan or search a material").fill("CZ00001");
    await page.getByLabel("Scan or search a material").press("Enter");
    await page.getByLabel("Quantity").fill("1");
    await page.getByRole("button", { name: "Save issue" }).click();
    await expect(page.getByText("An issue needs a job number.")).toBeVisible();
    expect(posts).toEqual([]);
  });

  test("scanner settings show the N60B broadcast defaults", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/scanner");
    await ready(page);
    await expect(page.getByLabel("Result action")).toHaveValue("android.intent.ACTION_DECODE_DATA");
    await expect(page.getByLabel("Result extra")).toHaveValue("barcode_string");
    await expect(page.getByLabel("Trigger action")).toHaveValue("android.intent.action.SCANNER_BUTTON_DOWN");
  });

  test("pulling the dashboard moves the list and refetches", async ({ page }) => {
    let reads = 0;
    page.on("request", (request) => {
      if (request.method() === "GET" && request.url().includes("/rest/v1/materials")) reads += 1;
    });
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/");
    await ready(page);
    const before = reads;
    await page.evaluate(() => {
      const start = new Touch({ identifier: 1, target: document.body, clientX: 180, clientY: 240 });
      window.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, cancelable: true, touches: [start] }));
      const move = new Touch({ identifier: 1, target: document.body, clientX: 180, clientY: 420 });
      window.dispatchEvent(new TouchEvent("touchmove", { bubbles: true, cancelable: true, touches: [move] }));
    });
    await expect.poll(async () => page.locator("[data-ptr-offset]").getAttribute("data-ptr-offset")).not.toBe("0");
    await page.evaluate(() => {
      window.dispatchEvent(new TouchEvent("touchend", { bubbles: true, cancelable: true, touches: [] }));
    });
    await expect.poll(async () => page.locator("[data-ptr-state]").getAttribute("data-ptr-state"), { timeout: 8000 }).toBe("idle");
    expect(reads).toBeGreaterThan(before);
  });

  test("the phone tab bar is a floating capsule that hides on scroll down", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto("#/materials");
    await ready(page);
    const chrome = page.getByTestId("phone-chrome");
    await expect(chrome).toHaveAttribute("data-chrome", "shown");
    const box = await chrome.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(402 - 2);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.x).toBeLessThanOrEqual(1);
    const nav = page.getByRole("navigation", { name: "Mobile" });
    const navBox = await nav.boundingBox();
    expect(navBox).not.toBeNull();
    expect(navBox!.width).toBeGreaterThan(240);
    for (const name of ["Dashboard", "Common", "Stock", "Products", "More"]) {
      await expect(nav.getByRole("link", { name, exact: true }).or(nav.getByRole("button", { name, exact: true }))).toBeVisible();
    }
    const scan = page.getByRole("button", { name: "Scan" });
    const scanBox = await scan.boundingBox();
    expect(scanBox).not.toBeNull();
    expect(scanBox!.height).toBeGreaterThanOrEqual(44);
    expect(scanBox!.width).toBeGreaterThanOrEqual(44);

    await page.evaluate(() => {
      const spacer = document.createElement("div");
      spacer.style.height = "3200px";
      document.querySelector("main")?.appendChild(spacer);
    });
    const clearance = await page.evaluate(() => {
      const main = document.querySelector("main");
      const bar = document.querySelector("[data-testid='phone-chrome']");
      if (!main || !bar) return -1;
      const pad = Number.parseFloat(getComputedStyle(main).paddingBottom);
      return bar.getBoundingClientRect().top - (window.innerHeight - pad);
    });
    expect(clearance).toBeGreaterThanOrEqual(0);

    await page.evaluate(() => window.scrollTo(0, 480));
    await expect(chrome).toHaveAttribute("data-chrome", "hidden");
    await page.evaluate(() => window.scrollTo(0, 200));
    await expect(chrome).toHaveAttribute("data-chrome", "shown");

    await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2 + 40));
    const onTop = await page.waitForFunction(() => {
      const el = document.querySelector("[data-testid='scroll-top']");
      if (!(el instanceof HTMLElement)) return null;
      const box = el.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const clear = hit === el || el.contains(hit);
      if (clear) el.click();
      return clear ? "ok" : `${Math.round(box.top)} ${hit?.tagName ?? "none"} ${hit?.getAttribute("data-testid") ?? ""} ${(hit?.className || "").toString().slice(0, 70)}`;
    });
    expect(await onTop.jsonValue()).toBe("ok");
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(8);

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect(chrome).toHaveAttribute("data-chrome", "shown");
  });

  test("an opened fold rail has a map pin, scrolls to Scanner, and has no light edge in the dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 884, height: 700 });
    await page.goto("#/");
    await ready(page);
    const rail = page.getByRole("navigation", { name: "Sections" });
    const mapLink = rail.getByRole("link", { name: "Warehouse map" });
    const icon = mapLink.locator("svg");
    const box = await icon.boundingBox();
    expect(box && box.width).toBeGreaterThanOrEqual(16);
    expect(box && box.height).toBeGreaterThanOrEqual(16);
    const scanner = rail.getByRole("link", { name: "Scanner" });
    await scanner.scrollIntoViewIfNeeded();
    await expect(scanner).toBeVisible();
    const edge = await rail.evaluate((node) => {
      const style = getComputedStyle(node);
      return { width: style.borderRightWidth, background: style.backgroundColor };
    });
    expect(edge.width).toBe("0px");
    expect(edge.background).toBe("rgb(22, 23, 27)");
  });

  test("an opened fold keeps the side rail and a desktop window keeps the sidebar", async ({ page }) => {
    await page.setViewportSize({ width: 884, height: 1104 });
    await page.goto("#/materials");
    await ready(page);
    await expect(page.getByTestId("phone-chrome")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("#/");
    await ready(page);
    await expect(page.getByTestId("phone-chrome")).toBeHidden();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  });

  test("collapsed list screens keep a search action", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto("#/materials");
    await ready(page);
    await page.evaluate(() => {
      const spacer = document.createElement("div");
      spacer.style.height = "800px";
      document.querySelector("main")?.appendChild(spacer);
      window.scrollTo(0, 200);
    });
    await expect(page.getByRole("button", { name: "Search" })).toBeVisible();
  });

  test("an open item covers the product list", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto("#/materials");
    await ready(page);
    await page.locator("[data-testid='catalogue-row']:visible").first().click();
    await expect(page.getByTestId("material-detail")).toBeVisible();
    const hit = await page.evaluate(() => {
      const target = document.elementFromPoint(200, window.innerHeight - 24);
      return target?.closest("[data-testid='catalogue-row']") ? "row" : "covered";
    });
    expect(hit).toBe("covered");
  });

  test("a broadcast-style scan opens the matching item", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/");
    await ready(page);
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent("cz-hardware-scan", { detail: "CZ00001", cancelable: true }));
    });
    await expect(page).toHaveURL(/item=m1/);
    await expect(page.getByRole("tab", { name: "Overview" })).toBeVisible();
  });

  for (const width of [360, 412]) {
    test(`long names wrap to two lines at ${width}px and keep the size visible`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 360 ? 720 : 915 });
      await page.goto("#/");
      await ready(page);
      const names = page.locator(".oui-common-name, .oui-move .oui-name-2");
      await expect(names.first()).toBeVisible();
      const shown = await names.evaluateAll((items) =>
        items.map((item) => {
          const style = getComputedStyle(item);
          const text = item.textContent ?? "";
          const token = text.match(/\d+mm/)?.[0] ?? "";
          const node = item.firstChild;
          let sizeVisible = false;
          if (node && token) {
            const start = text.indexOf(token);
            const range = document.createRange();
            range.setStart(node, start);
            range.setEnd(node, start + token.length);
            const rect = range.getBoundingClientRect();
            const box = item.getBoundingClientRect();
            sizeVisible = rect.height > 0 && rect.top >= box.top - 2 && rect.bottom <= box.bottom + 4;
          }
          return { clamp: style.getPropertyValue("-webkit-line-clamp"), sizeVisible, text };
        }),
      );
      expect(shown.length).toBeGreaterThan(0);
      expect(shown.every((row) => row.clamp === "2")).toBe(true);
      const hidden = shown.filter((row) => /150mm|200mm|250mm/.test(row.text) && !row.sizeVisible);
      expect(hidden, hidden.map((row) => row.text).join(" | ")).toEqual([]);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const capsule = await page.getByRole("navigation", { name: "Mobile" }).boundingBox();
      const last = await page.getByTestId("common-preview-row").last().boundingBox();
      expect(capsule && last && last.y + last.height).toBeLessThanOrEqual(capsule.y + 1);
    });
  }

  test("the item hero wraps a long name instead of cutting the size", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/materials?item=m2");
    await ready(page);
    const hero = page.getByTestId("material-detail").getByRole("heading", { name: /Firebreak Flex Duct/ });
    await expect(hero).toBeVisible();
    const result = await hero.evaluate((item) => {
      const style = getComputedStyle(item);
      const text = item.textContent ?? "";
      const token = "150mm";
      const start = text.indexOf(token);
      const range = document.createRange();
      range.setStart(item.firstChild!, start);
      range.setEnd(item.firstChild!, start + token.length);
      const rect = range.getBoundingClientRect();
      const box = item.getBoundingClientRect();
      return {
        clamp: style.getPropertyValue("-webkit-line-clamp"),
        sizeVisible: rect.height > 0 && rect.bottom <= box.bottom + 2,
      };
    });
    expect(result.clamp).toBe("3");
    expect(result.sizeVisible).toBe(true);
  });

  test("the item page keeps min and a movement line above the action bar", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 720 });
    await page.goto("#/materials?item=m1");
    await ready(page);
    await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
    await expect(page.getByTestId("item-title")).toBeHidden();
    await expect(page.getByTestId("material-detail").getByRole("heading", { name: "Test Block" })).toBeVisible();
    await page.locator(".item-pane").evaluate((node) => {
      node.scrollTop = 80;
      node.dispatchEvent(new Event("scroll"));
    });
    await expect(page.getByTestId("item-title")).toHaveText("Test Block");
    await expect(page.getByText("Min 1", { exact: true })).toBeVisible();
    await expect(page.getByText("A1-1", { exact: true })).toHaveCount(0);
    await expect(page.getByTestId("last-movement")).toContainText("Last movement");
    await expect(page.locator(".oui-chip", { hasText: "No movements yet" })).toHaveCount(0);
    await expect(page.getByTestId("material-detail").getByTestId("needs-restock")).toHaveCount(0);
    await page.locator(".item-pane").evaluate((node) => {
      node.scrollTop = node.scrollHeight;
    });
    const edit = await page.getByRole("button", { name: "Edit material" }).boundingBox();
    const actions = await page.locator(".oui-detail-actions").boundingBox();
    expect(edit && actions && edit.y + edit.height).toBeLessThanOrEqual((actions?.y ?? 0) + 20);
  });

  test("the idle dashboard is not running a looping animation", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await page.goto("#/");
    await ready(page);
    await page.waitForTimeout(600);
    const running = await page.evaluate(() =>
      document.getAnimations().filter((animation) => animation.playState === "running").map((animation) => {
        const effect = animation.effect;
        const target = effect && "target" in effect ? (effect.target as Element | null) : null;
        const timing = animation.effect?.getComputedTiming();
        return {
          name: target instanceof Element ? target.className.toString().slice(0, 80) : "",
          iterations: timing?.iterations ?? 1,
        };
      }),
    );
    const loops = running.filter((animation) => animation.iterations === Infinity);
    expect(loops).toEqual([]);
  });
});
