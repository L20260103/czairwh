import { expect, test } from "@playwright/test";

import { mockSupabase } from "./mock";

test.describe("custom items", () => {
  test("lists a custom receipt and does not treat it as a product", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/custom");
    await expect(page.getByTestId("custom-row")).toContainText("Return Air Box");
    await expect(page.getByTestId("custom-row")).toContainText("PO14931");
    await page.getByLabel("Search custom items").fill("PO00000");
    await expect(page.getByText("Nothing matches")).toBeVisible();
    await page.goto("#/materials");
    await expect(page.getByText("Return Air Box 790L")).toHaveCount(0);
  });

  test("requires a PO number before saving", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("#/custom");
    await page.getByTestId("custom-receive").click();
    await page.getByTestId("custom-save").click();
    await expect(page.getByText("Enter the PO number.")).toBeVisible();
  });

  test("the receipt flow links to custom items", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/move?type=receipt");
    await page.getByTestId("custom-receipt-link").click();
    await expect(page.getByTestId("custom-receipt-form")).toBeVisible();
  });

  test("screenshots", async ({ page }) => {
    await mockSupabase(page);
    const shots: [string, number, number, "light" | "dark"][] = [
      ["phone", 390, 844, "light"],
      ["phone", 390, 844, "dark"],
      ["fold", 829, 690, "light"],
      ["fold", 829, 690, "dark"],
      ["desktop", 1440, 900, "light"],
    ];
    for (const [name, width, height, scheme] of shots) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height });
      await page.goto("#/custom");
      await expect(page.getByTestId("custom-row")).toBeVisible();
      await page.screenshot({ path: `test-results/screens/custom-${name}-${scheme}.png` });
    }
  });

  test("issues a custom item to a job", async ({ page }) => {
    const mock = await mockSupabase(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("#/custom");
    await page.getByTestId("custom-issue").click();
    await page.getByTestId("custom-issue-job").fill("JB13037");
    await page.getByLabel("Taken by").click();
    await page.getByRole("option", { name: "Jack Li" }).click();
    await page.getByTestId("custom-issue-save").click();
    await expect.poll(() => mock.writes().some((line) => line.startsWith("PATCH custom_receipts"))).toBe(true);
  });
});
