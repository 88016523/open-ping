import { expect, test } from "@playwright/test";
import { E2E_PORT, E2E_SESSION_TOKEN } from "./env.mjs";

test.beforeEach(async ({ context }) => {
  await context.addCookies([{
    name: "op_session",
    value: E2E_SESSION_TOKEN,
    url: `http://localhost:${E2E_PORT}`,
    secure: true,
    httpOnly: true,
  }]);
});

test("self-hosted check interval accepts presets and arbitrary whole minutes", async ({ page }) => {
  await page.goto("/monitors/new");
  const minutes = page.getByRole("spinbutton", { name: "Minutes (1–1,440)" });
  const preset = page.getByRole("combobox", { name: "Check interval preset" });
  await expect(minutes).toHaveValue("10");

  for (const value of [1, 5, 10, 60, 1440]) {
    await preset.selectOption(String(value));
    await expect(minutes).toHaveValue(String(value));
  }
  await minutes.fill("37");
  await expect(minutes).toHaveValue("37");
  await expect(page.getByText("Up to 39 checks a day while active.", { exact: false })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(minutes).toBeVisible();
  await expect(preset).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
