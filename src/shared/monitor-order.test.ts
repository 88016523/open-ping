import { describe, expect, it } from "vitest";
import { MONITOR_TYPES } from "./states";
import { compareMonitorTypeName } from "./monitor-order";

describe("compareMonitorTypeName", () => {
  it("uses tab order across all six types, then alphabetical names", () => {
    const monitors = [
      ...[...MONITOR_TYPES].reverse().map((type) => ({ id: type, type, name: "Zulu" })),
      { id: "http-alpha", type: "http" as const, name: "Alpha" },
    ];
    expect(monitors.sort(compareMonitorTypeName).map((m) => m.id)).toEqual([
      "http-alpha", ...MONITOR_TYPES,
    ]);
  });

  it("uses ID as a deterministic tie-breaker for equal type and name", () => {
    const monitors = [
      { id: "second", type: "tcp" as const, name: "Port" },
      { id: "first", type: "tcp" as const, name: "Port" },
    ];
    expect(monitors.sort(compareMonitorTypeName).map((m) => m.id)).toEqual(["first", "second"]);
  });
});
