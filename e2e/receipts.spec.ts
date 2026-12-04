import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

async function railProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const rail = document.querySelector(".fold-rail");
    if (!(rail instanceof HTMLElement) || getComputedStyle(rail).display === "none") return ["rail hidden"];
    const problems: string[] = [];
    rail.scrollTop = rail.scrollHeight;
    const box = rail.getBoundingClientRect();
    const last = [...rail.querySelectorAll("a")].at(-1);
    if (!last) problems.push("no links");
    else {
      const item = last.getBoundingClientRect();
      const name = (last.textContent || "").trim();
      if (item.top < box.top - 2 || item.bottom > box.bottom + 2 || item.right > box.right + 2) problems.push(`${name} not reachable`);
    }
    return problems;
  });
}

test.describe("PO receipts", () => {
  test("lists the three migrated receipts and not custom items", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/receipts");
    await expect(page.getByTestId("receipt-row")).toHaveCount(5);
    await expect(page.getByTestId("receipt-row").filter({ hasText: "PO14931" })).toContainText("Job JB13037");
    await expect(page.getByTestId("receipt-row").filter({ hasText: "PO14859" })).toContainText("33 King St, Camberwell");
    await expect(page.getByTestId("receipt-row").filter({ hasText: "PO14864" })).toContainText("Job JB11772");
    await expect(page.getByTestId("receipt-row").filter({ hasText: "PO14866" })).toContainText("Job JB17028");
    const ventech = page.getByTestId("receipt-row").filter({ hasText: "PO14391" });
    await expect(ventech).toContainText("Job JB11899");
    await expect(ventech).toContainText("Ordered by Jack Li");
    await expect(ventech).toContainText("15 Davis Avenue, Camberwell");
    await expect(ventech).not.toContainText("Ventech");
    await expect(ventech.getByTestId("receipt-avatar")).toHaveText("JL");
    await expect(ventech.getByTestId("receipt-orderer")).toHaveText("JL");
    await expect(ventech.getByTestId("receipt-orderer")).toHaveAttribute("aria-label", "Ordered by Jack Li");
    await expect(ventech.getByTestId("receipt-orderer")).toHaveCSS("background-color", "rgb(11, 58, 103)");
    const ideal = page.getByTestId("receipt-row").filter({ hasText: "PO14931" });
    await expect(ideal.getByTestId("receipt-avatar")).toHaveText("IS");
    await expect(ideal.getByTestId("receipt-supplier")).toHaveText("Ideal Vent Supply");
    await expect(ideal.getByTestId("receipt-status")).toHaveText("Received");
    await expect(ideal.getByTestId("receipt-orderer")).toHaveCount(0);
    await expect(page.getByTestId("receipt-row").first()).not.toContainText(/reorder/i);
    await expect(page.getByTestId("receipt-date").first()).toHaveText("3 Dec");
    const dateAtEnd = await page.getByTestId("receipt-row").first().evaluate((row) => {
      const date = row.querySelector("[data-testid=receipt-date]");
      if (!(date instanceof HTMLElement) || !(date.parentElement instanceof HTMLElement)) return false;
      const rowBox = row.getBoundingClientRect();
      const trail = date.parentElement.getBoundingClientRect();
      return rowBox.right - trail.right < 24 && trail.left > rowBox.left + rowBox.width * 0.45;
    });
    expect(dateAtEnd).toBe(true);
    const searchFits = await page.getByTestId("receipt-search").evaluate((el) => {
      if (!(el instanceof HTMLInputElement)) return false;
      const style = getComputedStyle(el);
      const probe = document.createElement("span");
      probe.textContent = el.placeholder;
      probe.style.font = style.font;
      probe.style.position = "absolute";
      probe.style.visibility = "hidden";
      document.body.append(probe);
      const text = probe.getBoundingClientRect().width;
      probe.remove();
      const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      return el.clientWidth >= text + pad - 1;
    });
    expect(searchFits).toBe(true);
    for (const date of await page.getByTestId("receipt-date").all()) {
      const clipped = await date.evaluate((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > window.innerWidth - 8);
      expect(clipped).toBe(false);
    }
    for (const meta of await page.getByTestId("receipt-supplier").all()) {
      const clipped = await meta.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
      expect(clipped).toBe(false);
    }
    await page.goto("#/map");
    const locationCount = await page.getByTestId("warehouse-location-count").innerText();
    const locationTotal = Number(locationCount.split(" ")[0]);
    expect(locationCount).toBe(`${locationTotal} ${locationTotal === 1 ? "location" : "locations"}`);
    await page.goto("#/common");
    const commonClipped = await page.getByTestId("common-row").evaluateAll((rows) =>
      rows.some((row) => row.getBoundingClientRect().right > window.innerWidth - 4),
    );
    expect(commonClipped).toBe(false);
    await expect(page.getByRole("link", { name: "Custom items" })).toHaveCount(0);
    await page.goto("#/custom");
    await expect(page.getByTestId("po-receipts")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  });

  test("a receipt supplier tile matches Orders Sent", async ({ page }) => {
  await mockSupabase(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("#/orders?tab=receipts");
  const receipt = page.getByTestId("receipt-row").filter({ hasText: "PO14931" }).getByTestId("receipt-avatar");
  await expect(receipt).toHaveText("IS");
  const receiptColor = await receipt.evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.goto("#/orders?tab=sent");
  const sent = page.getByTestId("order-row").filter({ hasText: "Ideal Vent Supply" }).first().getByTestId("order-avatar");
  await expect(sent).toHaveText("IS");
  expect(await sent.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(receiptColor);
});

test("search and supplier filter narrow the log", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("#/receipts");
    await page.getByLabel("Search receipts").fill("33 King");
    await expect(page.getByTestId("receipt-row")).toHaveCount(1);
    await expect(page.getByTestId("receipt-row")).toContainText("PO14859");
    await page.getByLabel("Search receipts").fill("PO00000");
    await expect(page.getByText("Nothing matches")).toBeVisible();
  });

  test("a receipt opens its detail and a PO number is required", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/receipts?po=PO14931");
    await expect(page.getByTestId("receipt-detail")).toContainText("Return Air Box");
    await expect(page.getByTestId("receipt-detail")).toContainText("JB13037");
    await page.getByTestId("receipt-detail").getByRole("button", { name: "Receipts" }).click();
    await page.getByTestId("receipt-record").click();
    await page.getByTestId("receipt-save").click();
    await expect(page.getByText("Enter the PO number.")).toBeVisible();
  });

  test("the receipt form uses a photo button and filled fields", async ({ page }) => {
    await mockSupabase(page);
    for (const [width, height] of [
      [390, 844],
      [829, 690],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("#/receipts?receive=1");
      const form = page.getByTestId("receipt-form");
      await expect(form).toBeVisible();
      await expect(form.getByText("Choose photo")).toBeVisible();
      await expect(form.getByTestId("receipt-photo")).toHaveClass(/sr-only/);
      const fill = await form.getByRole("button", { name: "Received by" }).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(fill).toBe("rgb(243, 246, 248)");
      const supplier = await form.getByRole("combobox", { name: "Supplier" }).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(supplier).toBe(fill);
    }
  });

  test("stock receipt links to the PO log", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/move?type=receipt");
    await page.getByTestId("po-receipt-link").click();
    await expect(page.getByTestId("receipt-form")).toBeVisible();
  });

  test("the fold rail shows Receipts and a card uses the full row", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 829, height: 690 });
    await page.goto("#/receipts");
    await expect(page.getByTestId("receipt-row")).toHaveCount(5);
    expect(await railProblems(page)).toEqual([]);
    await expect(page.locator(".fold-rail").getByRole("link", { name: "Orders" })).toBeVisible();
    await expect(page.locator(".fold-rail").getByRole("link", { name: "Receipts History" })).toHaveCount(0);
    const card = await page.getByTestId("receipt-row").first().boundingBox();
    const main = await page.locator("main").boundingBox();
    expect(card && main && card.width > main.width * 0.85).toBeTruthy();
  });

  test("saves a PO without adding a product", async ({ page }) => {
    const mock = await mockSupabase(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("#/receipts");
    await page.getByTestId("receipt-record").click();
    await page.getByTestId("receipt-po").fill("PO15000");
    await page.getByTestId("receipt-job").fill("JB14000");
    await page.getByRole("button", { name: "Ordered by" }).click();
    await page.getByRole("option", { name: "Jack Li" }).click();
    await page.getByTestId("receipt-save").click();
    await expect(page.getByTestId("receipt-detail")).toContainText("PO15000");
    await expect.poll(() => mock.writes().some((line) => line.startsWith("POST po_receipts"))).toBe(true);
    await page.goto("#/materials");
    await expect(page.getByRole("heading", { name: "Products" })).toBeVisible();
    await expect(page.getByTestId("catalogue-row").filter({ hasText: "PO15000" })).toHaveCount(0);
  });

  test("screenshots", async ({ page }) => {
    await mockSupabase(page);
    const shots: [string, number, number, "light" | "dark"][] = [
      ["phone", 390, 844, "light"],
      ["phone", 390, 844, "dark"],
      ["fold", 829, 690, "light"],
      ["fold", 829, 690, "dark"],
      ["cover", 904, 2316, "light"],
      ["pda", 360, 720, "light"],
      ["desktop", 1440, 900, "light"],
    ];
    for (const [name, width, height, scheme] of shots) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height });
      await page.goto("#/receipts");
      await expect(page.getByText("PO14864")).toBeVisible();
      await page.screenshot({ path: `test-results/screens/receipts-${name}-${scheme}.png`, animations: "disabled" });
    }
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    for (const [name, width, height] of [
      ["phone", 390, 844],
      ["fold", 829, 690],
      ["desktop", 1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("#/receipts?receive=1");
      const form = page.getByTestId("receipt-form");
      await expect(form).toBeVisible();
      await form.getByText("Choose photo").scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/screens/receipts-form-${name}-light.png`, animations: "disabled" });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("#/receipts?receive=1");
    const preview = page.getByTestId("receipt-form");
    await preview.getByTestId("receipt-photo").setInputFiles({
      name: "slip.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC",
        "base64",
      ),
    });
    await expect(preview.getByText("Change photo")).toBeVisible();
    await expect(preview.getByAltText("Packing slip preview")).toBeVisible();
    await page.screenshot({ path: "test-results/screens/receipts-form-photo-light.png", animations: "disabled" });
    await page.goto("#/receipts?po=PO14864");
    await expect(page.getByTestId("receipt-detail")).toBeVisible();
    await page.screenshot({ path: "test-results/screens/receipts-detail-light.png", animations: "disabled" });
  });
});
