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
      if (item.height < 8 || item.top < box.top - 2 || item.bottom > box.bottom + 2 || item.right > box.right + 2) problems.push(`${name} not reachable`);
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
  await expect(page.getByTestId("fold-rail-more")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/fold-rail-open.png", animations: "disabled" });
  await page.getByTestId("fold-rail-more").click();
  await page.evaluate(() => {
    const rail = document.querySelector(".fold-rail");
    if (rail instanceof HTMLElement) rail.scrollTop = rail.scrollHeight;
  });
  await expect(page.getByTestId("fold-rail-more")).toBeHidden();
  expect(await railProblems(page)).toEqual([]);
  await page.screenshot({ path: "test-results/screens/fold-rail-end.png", animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("#/services");
  await expect(page.getByRole("link", { name: "Services" })).toBeVisible();
  await page.screenshot({ path: "test-results/screens/services-list-desktop.png", animations: "disabled" });
});
