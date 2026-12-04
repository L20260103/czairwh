import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test("home screen manifest, icons, and iPhone meta", async ({ page, request }) => {
  await page.goto("#/");
  expect(await page.locator('link[rel="manifest"]').getAttribute("href")).toBe("/czairwh/manifest.webmanifest");
  expect(await page.locator('meta[name="apple-mobile-web-app-capable"]').getAttribute("content")).toBe("yes");
  expect(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute("content")).toBe("Coolzone WH");
  expect(await page.locator('meta[name="viewport"]').getAttribute("content")).toContain("viewport-fit=cover");
  expect(await page.locator('link[rel="apple-touch-startup-image"]').count()).toBeGreaterThan(0);
  const manifest = await (await request.get("/czairwh/manifest.webmanifest")).json();
  expect(manifest.name).toBe("Coolzone Warehouse");
  expect(manifest.short_name).toBe("Coolzone WH");
  expect(manifest.start_url).toBe("/czairwh/");
  expect(manifest.scope).toBe("/czairwh/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.background_color).toBe("#f6f6f8");
  expect(manifest.theme_color).toBe("#12609e");
  const expected: Record<string, number> = {
    "/czairwh/icon-192.png": 192,
    "/czairwh/icon-512.png": 512,
    "/czairwh/apple-touch-icon.png": 180,
  };
  for (const icon of manifest.icons) {
    const size = expected[icon.src];
    expect(size, icon.src).toBeTruthy();
    const body = await (await request.get(icon.src)).body();
    expect(pngSize(body)).toEqual({ width: size, height: size });
  }
  expect(await page.evaluate(() => navigator.serviceWorker?.controller ?? null)).toBeNull();
});

test("iPhone 15 Pro dashboard, orders, and scanner", async ({ page }) => {
  await mockSupabase(page);
  await page.goto("#/");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.screenshot({ path: "test-results/screens/ios-dashboard.png", animations: "disabled" });
  await page.goto("#/orders");
  await expect(page.getByTestId("order-segments")).toBeVisible();
  await expect(page.getByTestId("orders-subtitle")).toHaveText("Orders we sent");
  await page.screenshot({ path: "test-results/screens/ios-orders.png", animations: "disabled" });
  await page.goto("#/scanner");
  await expect(page.getByTestId("ios-camera-note")).toContainText("iPhone");
  await page.screenshot({ path: "test-results/screens/ios-scanner.png", animations: "disabled" });
});
