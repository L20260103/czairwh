import { expect, test, type Page } from "@playwright/test";

import { mockSupabase } from "./mock";

async function railProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const rail = document.querySelector(".fold-rail");
    if (!(rail instanceof HTMLElement) || getComputedStyle(rail).display === "none") return ["rail hidden"];
    const problems: string[] = [];
    const box = rail.getBoundingClientRect();
    if (rail.scrollHeight - rail.clientHeight > 1) problems.push(`overflow ${rail.scrollHeight - rail.clientHeight}`);
    for (const link of rail.querySelectorAll("a")) {
      const item = link.getBoundingClientRect();
      const name = (link.textContent || "").trim();
      if (item.top < box.top - 1 || item.bottom > box.bottom + 1 || item.right > box.right + 1) problems.push(`${name} clipped`);
    }
    return problems;
  });
}

test("service parts list, filter, and a two-line form", async ({ page }) => {
  const mock = await mockSupabase(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("#/services");
  await expect(page.getByTestId("service-row")).toHaveCount(2);
  await expect(page.getByTestId("service-row").filter({ hasText: "PO-SERVICE-1" })).toContainText("3 parts");
  await expect(page.getByTestId("service-row").filter({ hasText: "PO-SERVICE-1" })).toContainText("Daikin Australia");
  await page.getByTestId("service-search").fill("DK-200");
  await expect(page.getByTestId("service-row")).toHaveCount(1);
  await page.getByTestId("service-search").fill("");
  await page.getByTestId("service-filter-Hisense").click();
  await expect(page.getByTestId("service-row")).toHaveCount(1);
  await expect(page.getByTestId("service-row")).toContainText("PO-SERVICE-2");
  await page.getByRole("button", { name: "All" }).click();
  await page.getByTestId("service-new").click();
  await expect(page.getByTestId("service-line")).toHaveCount(2);
  await page.getByTestId("service-po").fill("PO-SERVICE-9");
  await page.getByPlaceholder("Part name").nth(0).fill("TEST coil");
  await page.getByPlaceholder("Part name").nth(1).fill("TEST valve");
  await page.screenshot({ path: "test-results/screens/services-form-phone.png", animations: "disabled" });
  await page.getByTestId("service-save").click();
  await expect.poll(() => mock.writes().some((line) => line.startsWith("POST service_part_receipts"))).toBe(true);
  await expect.poll(() => mock.writes().some((line) => line.startsWith("POST service_part_lines"))).toBe(true);
});

test("service screenshots", async ({ page }) => {
  await mockSupabase(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("#/services");
  await expect(page.getByText("PO-SERVICE-1")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/services-list-phone.png", animations: "disabled" });
  await page.setViewportSize({ width: 829, height: 690 });
  await page.goto("#/services");
  expect(await railProblems(page)).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("#/services");
  await expect(page.getByRole("link", { name: "Services" })).toBeVisible();
  await page.screenshot({ path: "test-results/screens/services-list-desktop.png", animations: "disabled" });
});
