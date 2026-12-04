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

test.describe("tool checkouts", () => {
  test("shows the scissor lift as out, with Sydney time", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/tools");
    await expect(page.getByTestId("tool-row")).toHaveCount(1);
    await expect(page.getByTestId("tool-row")).toContainText("Scissor lift");
    await expect(page.getByTestId("tool-row")).toContainText("Sam Sun");
    await expect(page.getByTestId("tool-when")).toHaveText("2 Dec 16:19");
    const toolClipped = await page.getByTestId("tool-when").evaluate((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > window.innerWidth - 8);
    expect(toolClipped).toBe(false);
    const metaClipped = await page.getByTestId("tool-meta").evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    expect(metaClipped).toBe(false);
    await expect(page.getByTestId("tool-row")).toContainText("Job JB16868");
    await page.getByRole("button", { name: "Returned", exact: true }).click();
    await expect(page.getByText("Nothing has been returned")).toBeVisible();
    await page.goto("#/materials");
    await expect(page.getByText("Scissor lift")).toHaveCount(0);
  });

  test("requires a tool name and can mark the lift returned", async ({ page }) => {
    const mock = await mockSupabase(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("#/tools?new=1");
    await expect(page.getByTestId("tool-form")).toBeVisible();
    await page.getByTestId("tool-save").click();
    await expect(page.getByText("Enter the tool.")).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await page.getByTestId("tool-return").click();
    await page.getByTestId("return-date").fill("02/12/2026");
    await page.getByTestId("return-time").fill("18:00");
    await page.getByTestId("return-save").click();
    await expect.poll(() => mock.writes().some((line) => line.startsWith("PATCH tool_checkouts"))).toBe(true);
  });

  test("the fold rail still shows every destination including Tools", async ({ page }) => {
    await mockSupabase(page);
    await page.setViewportSize({ width: 829, height: 690 });
    await page.goto("#/tools");
    await expect(page.getByTestId("tool-row")).toBeVisible();
    expect(await railProblems(page)).toEqual([]);
    await expect(page.locator(".fold-rail").getByRole("link", { name: "Tools" })).toBeVisible();
    await expect(page.locator(".fold-rail").getByRole("link", { name: "Receipts History" })).toHaveCount(0);
  });

  test("screenshots", async ({ page }) => {
    await mockSupabase(page);
    const shots: [string, number, number, "light" | "dark"][] = [
      ["phone", 390, 844, "light"],
      ["phone", 390, 844, "dark"],
      ["fold", 829, 690, "light"],
      ["fold", 829, 690, "dark"],
      ["desktop", 1440, 900, "light"],
      ["pda", 360, 720, "light"],
    ];
    for (const [name, width, height, scheme] of shots) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height });
      await page.goto("#/tools");
      await expect(page.getByText("Scissor lift")).toBeVisible();
      await page.screenshot({ path: `test-results/screens/tools-${name}-${scheme}.png`, animations: "disabled" });
    }
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    for (const [name, width, height] of [
      ["phone", 390, 844],
      ["fold", 829, 690],
      ["desktop", 1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("#/tools?new=1");
      const form = page.getByTestId("tool-form");
      await expect(form).toBeVisible();
      const fill = await form.getByRole("button", { name: "Who has it" }).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(fill).toBe("rgb(243, 246, 248)");
      await page.screenshot({ path: `test-results/screens/tools-form-${name}-light.png`, animations: "disabled" });
    }
  });
});
