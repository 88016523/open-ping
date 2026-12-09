import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";

const migration = readFileSync(new URL("../migrations/0033_self_hosted_intervals.sql", import.meta.url), "utf8");

describe("self-hosted interval migration", () => {
  it("moves only old polled defaults and advances only active due times", () => {
    const db = new DatabaseSync(":memory:");
    try {
      db.exec("CREATE TABLE monitors (id TEXT PRIMARY KEY, type TEXT, interval_seconds INTEGER, enabled INTEGER, paused INTEGER)");
      db.exec("CREATE TABLE monitor_state (monitor_id TEXT PRIMARY KEY, state TEXT, last_checked_at INTEGER, next_check_at INTEGER)");
      const rows = [
        ["active", "http", 720, 1, 0, "up", 1000000, 1720000],
        ["off", "dns", 720, 1, 0, "scheduled_off", 1000000, 9000000],
        ["maintenance", "tcp", 720, 1, 0, "maintenance", 1000000, 9000000],
        ["disabled", "cert", 720, 0, 0, "up", 1000000, 1720000],
        ["paused", "domain", 720, 1, 1, "paused", 1000000, 1720000],
        ["heartbeat", "heartbeat", 720, 1, 0, "up", 1000000, 1720000],
        ["custom", "http", 3600, 1, 0, "up", 1000000, 4600000],
      ];
      const monitor = db.prepare("INSERT INTO monitors VALUES (?, ?, ?, ?, ?)");
      const state = db.prepare("INSERT INTO monitor_state VALUES (?, ?, ?, ?)");
      for (const [id, type, interval, enabled, paused, status, checked, next] of rows) {
        monitor.run(id, type, interval, enabled, paused);
        state.run(id, status, checked, next);
      }
      db.exec(migration);
      const result = db.prepare("SELECT m.id, m.interval_seconds AS interval, s.next_check_at AS next FROM monitors m JOIN monitor_state s ON s.monitor_id = m.id ORDER BY m.id").all();
      expect(result).toEqual([
        { id: "active", interval: 600, next: 1600000 },
        { id: "custom", interval: 3600, next: 4600000 },
        { id: "disabled", interval: 600, next: 1720000 },
        { id: "heartbeat", interval: 720, next: 1720000 },
        { id: "maintenance", interval: 600, next: 9000000 },
        { id: "off", interval: 600, next: 9000000 },
        { id: "paused", interval: 600, next: 1720000 },
      ]);
    } finally {
      db.close();
    }
  });
});
