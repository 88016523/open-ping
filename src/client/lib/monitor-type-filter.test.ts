import { describe, expect, it } from "vitest";
import { activeMonitorType, filterByMonitorType, filterGroupsByMonitorType, monitorTypeCounts } from "./monitor-type-filter";
import { MONITOR_TYPES } from "../../shared/states";

const items = MONITOR_TYPES.map((type, index) => ({ id: index, type }));

describe("monitor type filters", () => {
  it("counts and selects every supported monitor type in the shared order", () => {
    expect(monitorTypeCounts(items)).toEqual(Object.fromEntries(MONITOR_TYPES.map((type) => [type, 1])));
    for (const type of MONITOR_TYPES) {
      expect(filterByMonitorType(items, type).map((item) => item.type)).toEqual([type]);
    }
    expect(filterByMonitorType(items, "all")).toEqual(items);
  });

  it("falls back to All when a selected type disappears on refresh", () => {
    expect(activeMonitorType("tcp", items)).toBe("tcp");
    expect(activeMonitorType("tcp", items.filter((item) => item.type !== "tcp"))).toBe("all");
    expect(activeMonitorType("tcp", [])).toBe("all");
  });

  it("keeps the public group's order and drops only empty groups", () => {
    const groups = [
      { name: "Storefront", services: [items[0]!, items[3]!] },
      { name: "Database", services: [items[2]!] },
      { name: "Backend", services: [items[3]!] },
    ];
    expect(filterGroupsByMonitorType(groups, "tcp")).toEqual([
      { name: "Storefront", services: [items[3]] },
      { name: "Backend", services: [items[3]] },
    ]);
    expect(filterGroupsByMonitorType(groups, "all")).toEqual(groups);
    expect(groups[0]!.services).toHaveLength(2);
  });

  it("keeps older public services without a type on All only", () => {
    const older = [{ id: 99, type: undefined }, items[0]!];
    expect(filterByMonitorType(older, "all")).toHaveLength(2);
    expect(filterByMonitorType(older, "http")).toEqual([items[0]]);
  });
});
