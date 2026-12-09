import { env, exports } from "cloudflare:workers";
import { applyD1Migrations } from "cloudflare:test";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import "../../src/worker/index";
import { getMonitor } from "../../src/worker/db/monitors";

const ORIGIN = "https://openping.test";
const auth = { authorization: "Bearer integration-api-token" };

function request(path: string, method = "GET", body?: unknown, authenticated = true) {
  return exports.default.fetch(`${ORIGIN}${path}`, {
    method,
    headers: authenticated ? { ...auth, ...(body === undefined ? {} : { "content-type": "application/json" }) } : {},
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});

afterEach(() => vi.restoreAllMocks());

describe("duplicate monitor", () => {
  it("copies edited settings and hidden credentials into a new paused HTTP monitor", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
    const original = await request("/api/monitors", "POST", {
      type: "http",
      name: "Payments API",
      intervalSeconds: 300,
      config: { url: "https://payments.example.com/health", auth: { type: "bearer", token: "private-bearer" } },
      assertions: [{ kind: "contains", value: "ok" }],
      schedule: { mode: "always" },
      notify: { channels: [] },
      public: { visible: true, name: "Payments" },
    });
    expect(original.status).toBe(201);
    const sourceId = (await original.json<{ monitor: { id: string } }>()).monitor.id;
    expect((await request(`/api/monitors/${sourceId}/pause`, "POST")).status).toBe(200);

    const source = (await (await request(`/api/monitors/${sourceId}`)).json<{
      monitor: { type: string; config: { url: string; auth: { type: string; token: string } }; intervalSeconds: number;
        assertions: unknown[]; schedule: unknown; notify: unknown; public: unknown; confirmFailures: string; enabled: boolean; paused: boolean };
    }>()).monitor;
    expect(source.config.auth.token).toBe("");
    expect(source.paused).toBe(true);
    const body = {
      type: source.type,
      name: "Payments API (copy)",
      enabled: source.enabled,
      confirmFailures: source.confirmFailures,
      intervalSeconds: 60,
      config: { ...source.config, url: "https://payments-copy.example.com/health" },
      assertions: source.assertions,
      schedule: source.schedule,
      notify: source.notify,
      public: source.public,
    };
    expect((await request(`/api/monitors/${sourceId}/duplicate`, "POST", body, false)).status).toBe(401);
    expect((await request("/api/monitors/missing/duplicate", "POST", body)).status).toBe(404);
    expect((await request(`/api/monitors/${sourceId}/duplicate`, "POST", { ...body, type: "dns" })).status).toBe(400);

    const copied = await request(`/api/monitors/${sourceId}/duplicate`, "POST", body);
    expect(copied.status).toBe(201);
    const result = await copied.json<{
      monitor: { id: string; name: string; paused: boolean; config: { auth: { token: string } }; intervalSeconds: number };
      firstCheck: { status: string; reason: string };
    }>();
    expect(result.monitor.id).not.toBe(sourceId);
    expect(result.monitor).toMatchObject({ name: "Payments API (copy)", paused: true, intervalSeconds: 60 });
    expect(result.monitor.config.auth.token).toBe("");
    expect(result.firstCheck).toMatchObject({ status: "skipped", reason: "disabled" });
    const saved = await getMonitor(env, result.monitor.id);
    expect(saved?.config).toMatchObject({ url: "https://payments-copy.example.com/health", auth: { token: "private-bearer" } });
    expect(saved?.assertions).toHaveLength(1);
    expect(saved?.public).toMatchObject({ visible: true, name: "Payments" });
    expect((await getMonitor(env, sourceId))?.config).toMatchObject({ url: "https://payments.example.com/health" });
    const history = await env.DB.prepare("SELECT COUNT(*) AS n FROM samples WHERE monitor_id = ?").bind(result.monitor.id).first<{ n: number }>();
    expect(history?.n).toBe(0);

    const withoutAuth = await request(`/api/monitors/${sourceId}/duplicate`, "POST", {
      ...body, name: "Payments without auth", config: { ...body.config, auth: { type: "none" } },
    });
    expect(withoutAuth.status).toBe(201);
    const otherId = (await withoutAuth.json<{ monitor: { id: string } }>()).monitor.id;
    expect((await getMonitor(env, otherId))?.config).toMatchObject({ auth: { type: "none" } });
    expect((await getMonitor(env, otherId))?.config).not.toHaveProperty("auth.token");
  });

  it("preserves heartbeat settings but issues a new one-time ingestion token", async () => {
    const original = await request("/api/monitors", "POST", {
      type: "heartbeat", name: "Nightly backup", config: { intervalSeconds: 3600, graceSeconds: 300, secret: "shared-secret" },
    });
    expect(original.status).toBe(201);
    const first = (await original.json<{ monitor: { id: string; heartbeatToken: string } }>()).monitor;
    const source = (await (await request(`/api/monitors/${first.id}`)).json<{
      monitor: { type: string; config: { intervalSeconds: number; graceSeconds: number; secret: string }; schedule: unknown; enabled: boolean };
    }>()).monitor;
    expect(source.config.secret).toBe("");

    const copied = await request(`/api/monitors/${first.id}/duplicate`, "POST", {
      type: source.type, name: "Nightly backup (copy)", config: source.config,
      schedule: source.schedule, enabled: source.enabled,
    });
    expect(copied.status).toBe(201);
    const second = (await copied.json<{
      monitor: { id: string; heartbeatToken: string; config: { secret: string } };
    }>()).monitor;
    expect(second.id).not.toBe(first.id);
    expect(second.heartbeatToken).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(second.heartbeatToken).not.toBe(first.heartbeatToken);
    expect(second.config.secret).toBe("");
    expect((await getMonitor(env, second.id))?.config).toMatchObject({ secret: "shared-secret", intervalSeconds: 3600 });
    const hashes = await env.DB.prepare("SELECT heartbeat_token_hash FROM monitors WHERE id IN (?, ?) ORDER BY id")
      .bind(first.id, second.id).all<{ heartbeat_token_hash: string }>();
    expect(hashes.results).toHaveLength(2);
    expect(hashes.results[0]!.heartbeat_token_hash).not.toBe(hashes.results[1]!.heartbeat_token_hash);
    expect((await (await request(`/api/monitors/${second.id}`)).json<{ monitor: { heartbeatToken: string | null } }>()).monitor.heartbeatToken).toBeNull();
  });
});
