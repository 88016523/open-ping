import { MONITOR_TYPES, type MonitorType } from "../../shared/states";

export type MonitorTypeFilter = "all" | MonitorType;

export function monitorTypeCounts(items: readonly { type?: MonitorType }[]) {
  const counts = Object.fromEntries(MONITOR_TYPES.map((type) => [type, 0])) as Record<MonitorType, number>;
  for (const item of items) {
    if (item.type && item.type in counts) counts[item.type]++;
  }
  return counts;
}

export function activeMonitorType(
  selected: MonitorTypeFilter,
  items: readonly { type?: MonitorType }[],
): MonitorTypeFilter {
  return selected !== "all" && monitorTypeCounts(items)[selected] === 0 ? "all" : selected;
}

export function filterByMonitorType<T extends { type?: MonitorType }>(
  items: readonly T[],
  selected: MonitorTypeFilter,
): T[] {
  return selected === "all" ? [...items] : items.filter((item) => item.type === selected);
}

export function filterGroupsByMonitorType<T extends { type?: MonitorType }, G extends { services: T[] }>(
  groups: readonly G[],
  selected: MonitorTypeFilter,
): G[] {
  if (selected === "all") return [...groups];
  return groups
    .map((group) => ({ ...group, services: filterByMonitorType(group.services, selected) }))
    .filter((group) => group.services.length > 0) as G[];
}
