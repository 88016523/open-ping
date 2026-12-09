import { expect, test } from "@playwright/test";
import { E2E_CSRF, E2E_PORT, E2E_SESSION_TOKEN } from "./env.mjs";

const base = `http://localhost:${E2E_PORT}`;
const headers = {
  cookie: `op_session=${E2E_SESSION_TOKEN}`,
  "x-csrf-token": E2E_CSRF,
  "content-type": "application/json",
};

test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: "op_session", value: E2E_SESSION_TOKEN, url: base, secure: true, httpOnly: true }]);
});

test("duplicates an existing monitor through a prefilled, editable creation form", async ({ page, request }) => {
  const name = `Copy source ${Date.now().toString(36)}`;
  const target = "https://copy-source.example.com/health";
  const source = await request.post("/api/monitors", {
    data: {
      type: "http", name, enabled: false, intervalSeconds: 300,
      config: { url: target, auth: { type: "bearer", token: "private-token" } },
      schedule: { mode: "always" },
    },
    headers,
  });
  expect(source.status(), await source.text()).toBe(201);
  const sourceId = ((await source.json()) as { monitor: { id: string } }).monitor.id;

  await page.goto(`/monitors/${sourceId}`);
  await page.getByRole("link", { name: "Duplicate" }).click();
  await expect(page).toHaveURL(new RegExp(`/monitors/new\\?copy=${sourceId}$`));
  await expect(page.getByRole("heading", { name: "Duplicate monitor" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(`${name} (copy)`);
  await expect(page.getByRole("textbox", { name: "URL", exact: true })).toHaveValue(target);
  await expect(page.getByRole("spinbutton", { name: "Minutes (1–1,440)" })).toHaveValue("5");
  await expect(page.getByRole("textbox", { name: "Token", exact: true })).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "Type" })).toBeDisabled();

  const copyName = `${name} staging`;
  await page.getByRole("textbox", { name: "Name", exact: true }).fill(copyName);
  await page.getByRole("spinbutton", { name: "Minutes (1–1,440)" }).fill("37");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.getByRole("button", { name: "Create copy" }).click();
  await expect(page).toHaveURL(/\/monitors\/mon_[^/]+$/);
  await expect(page.getByRole("heading", { name: copyName })).toBeVisible();

  const copyId = new URL(page.url()).pathname.split("/").at(-1)!;
  expect(copyId).not.toBe(sourceId);
  const copied = await request.get(`/api/monitors/${copyId}`, { headers });
  expect(copied.status()).toBe(200);
  expect((await copied.json() as { monitor: { intervalSeconds: number; enabled: boolean } }).monitor)
    .toMatchObject({ intervalSeconds: 2220, enabled: false });
  const original = await request.get(`/api/monitors/${sourceId}`, { headers });
  expect((await original.json() as { monitor: { name: string; intervalSeconds: number } }).monitor)
    .toMatchObject({ name, intervalSeconds: 300 });
});

test("a duplicated heartbeat shows a fresh one-time URL", async ({ page, request }) => {
  const name = `Backup job ${Date.now().toString(36)}`;
  const source = await request.post("/api/monitors", {
    data: { type: "heartbeat", name, config: { intervalSeconds: 3600, graceSeconds: 300, secret: "shared-secret" } },
    headers,
  });
  expect(source.status(), await source.text()).toBe(201);
  const original = (await source.json() as { monitor: { id: string; heartbeatToken: string } }).monitor;

  await page.goto(`/monitors/${original.id}`);
  await page.getByRole("link", { name: "Duplicate" }).click();
  await expect(page.getByRole("heading", { name: "Duplicate monitor" })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Interval (seconds)" })).toHaveValue("3600");
  await expect(page.getByRole("textbox", { name: "Shared secret" })).toHaveValue("");
  await page.getByRole("button", { name: "Create copy" }).click();
  await expect(page).toHaveURL(/\/monitors\/mon_[^/]+$/);
  const code = page.locator("code").filter({ hasText: `${base}/hb/` }).first();
  await expect(code).toBeVisible();
  const newUrl = await code.innerText();
  expect(newUrl).not.toContain(original.heartbeatToken);
});
