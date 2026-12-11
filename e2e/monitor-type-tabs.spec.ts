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

test("filters the three monitor lists without changing the public overall status", async ({ page, request }) => {
  const stamp = Date.now().toString(36);
  const httpName = `Web ${stamp}`;
  const tcpName = `Port ${stamp}`;
  const createMonitor = async (name: string, type: string, config: unknown) => {
    const response = await request.post("/api/monitors", {
      data: { name, type, config, enabled: false, public: { visible: true, group: type === "http" ? "Web" : "Ports" } },
      headers,
    });
    expect(response.status(), await response.text()).toBe(201);
    return (await response.json() as { monitor: { id: string } }).monitor.id;
  };
  const httpId = await createMonitor(httpName, "http", { url: `https://web-${stamp}.example.com/` });
  const tcpId = await createMonitor(tcpName, "tcp", { host: "203.0.113.10", port: 8080 });

  await page.goto("/");
  const overview = page.locator("#overview-monitor-list");
  await expect(overview.getByText(httpName)).toBeVisible();
  await expect(overview.getByText(tcpName)).toBeVisible();
  const overviewTabs = page.getByRole("tablist", { name: "Filter monitors by type" });
  await overviewTabs.getByRole("tab", { name: /^TCP/ }).click();
  await expect(overview.getByText(tcpName)).toBeVisible();
  await expect(overview.getByText(httpName)).toHaveCount(0);
  await overviewTabs.getByRole("tab", { name: /^All/ }).click();
  await expect(overview.getByText(httpName)).toBeVisible();

  await page.goto("/monitors");
  const list = page.locator("#manage-monitor-list");
  const manageTabs = page.getByRole("tablist", { name: "Filter monitors by type" });
  await manageTabs.getByRole("tab", { name: /^TCP/ }).click();
  await expect(list.getByText(tcpName).filter({ visible: true }).first()).toBeVisible();
  await expect(list.getByText(httpName)).toHaveCount(0);
  await page.getByRole("searchbox", { name: "Search monitors" }).fill(httpName);
  await expect(list.getByText("No monitors match those filters.")).toBeVisible();
  await page.getByRole("searchbox", { name: "Search monitors" }).clear();
  await page.getByLabel(`Select ${tcpName}`).filter({ visible: true }).check();
  await manageTabs.getByRole("tab", { name: /^HTTP/ }).click();
  await expect(page.getByText("1 of 2 selected").filter({ visible: true })).toBeVisible();
  await expect(list.getByText(httpName).filter({ visible: true }).first()).toBeVisible();
  await expect(list.getByText(tcpName)).toHaveCount(0);

  const slug = `types-${stamp}`;
  const response = await request.post("/api/status-pages", {
    data: { name: `Type filters ${stamp}`, slug, enabled: true, includeMode: "monitors", monitorIds: [httpId, tcpId] },
    headers,
  });
  expect(response.status(), await response.text()).toBe(201);
  await page.goto(`/status/${slug}`);
  const publicList = page.locator("#public-service-list");
  await expect(publicList.getByText(httpName)).toBeVisible();
  await expect(publicList.getByText(tcpName)).toBeVisible();
  const overall = await page.locator("main > section").first().innerText();
  const publicTabs = page.getByRole("tablist", { name: "Filter monitors by type" });
  await publicTabs.getByRole("tab", { name: /^TCP/ }).click();
  await expect(publicList.getByText(tcpName)).toBeVisible();
  await expect(publicList.getByText(httpName)).toHaveCount(0);
  await expect(publicList.getByRole("heading", { name: "Web" })).toHaveCount(0);
  expect(await page.locator("main > section").first().innerText()).toBe(overall);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await publicTabs.getByRole("tab", { name: /^All/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(publicTabs.getByRole("tab", { name: /^HTTP/ })).toHaveAttribute("aria-selected", "true");
  await expect(publicList.getByText(httpName)).toBeVisible();

  for (const path of ["/", "/monitors"]) {
    await page.goto(path);
    await expect(page.getByRole("tablist", { name: "Filter monitors by type" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  }
});

test("All orders each list by type and name, including public services within a group", async ({ page, request }) => {
  const stamp = Date.now().toString(36);
  const httpAlpha = `Alpha web ${stamp}`;
  const httpZulu = `Zulu web ${stamp}`;
  const tcpAlpha = `Alpha port ${stamp}`;
  const names = [httpAlpha, httpZulu, tcpAlpha];
  const create = async (name: string, type: string, config: unknown, sortOrder: number) => {
    const response = await request.post("/api/monitors", {
      data: { name, type, config, enabled: false, public: { visible: true, group: "Mixed", sortOrder } },
      headers,
    });
    expect(response.status(), await response.text()).toBe(201);
    return (await response.json() as { monitor: { id: string } }).monitor.id;
  };
  const tcpId = await create(tcpAlpha, "tcp", { host: "203.0.113.10", port: 8080 }, 0);
  const zuluId = await create(httpZulu, "http", { url: `https://zulu-${stamp}.example.com/` }, 1);
  const alphaId = await create(httpAlpha, "http", { url: `https://alpha-${stamp}.example.com/` }, 99);
  const orderOf = (rows: string[]) => rows.flatMap((row) => names.filter((name) => row.includes(name)));

  await page.goto("/");
  const overview = page.locator("#overview-monitor-list");
  await expect(overview.getByText(httpAlpha)).toBeVisible();
  expect(orderOf(await overview.locator(":scope > div").allTextContents())).toEqual(names);
  await page.getByRole("tablist", { name: "Filter monitors by type" }).getByRole("tab", { name: /^HTTP/ }).click();
  expect(orderOf(await overview.locator(":scope > div").allTextContents())).toEqual(names.slice(0, 2));

  await page.goto("/monitors");
  const list = page.locator("#manage-monitor-list");
  await expect(list.getByText(httpAlpha).filter({ visible: true }).first()).toBeVisible();
  expect(orderOf(await list.locator(".stagger > div.animate-enter").allTextContents())).toEqual(names);
  await page.getByRole("combobox", { name: "Sort monitors" }).selectOption("name");
  expect(orderOf(await list.locator(".stagger > div.animate-enter").allTextContents())).toEqual(names);

  const slug = `type-order-${stamp}`;
  const response = await request.post("/api/status-pages", {
    data: { name: `Type order ${stamp}`, slug, enabled: true, includeMode: "monitors", monitorIds: [tcpId, zuluId, alphaId] },
    headers,
  });
  expect(response.status(), await response.text()).toBe(201);
  await page.goto(`/status/${slug}`);
  const rows = page.locator("#public-service-list section .divide-y > div");
  await expect(rows).toHaveCount(3);
  expect(orderOf(await rows.allTextContents())).toEqual(names);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(orderOf(await rows.allTextContents())).toEqual(names);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
});
