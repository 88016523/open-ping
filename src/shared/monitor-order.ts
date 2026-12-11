import { MONITOR_TYPES, type MonitorType } from "./states";

/** Match the type tabs, then sort names alphabetically with a stable ID tie-breaker. */
export function compareMonitorTypeName(
  a: { type: MonitorType; name: string; id: string },
  b: { type: MonitorType; name: string; id: string },
): number {
  return (
    MONITOR_TYPES.indexOf(a.type) - MONITOR_TYPES.indexOf(b.type) ||
    a.name.localeCompare(b.name) ||
    a.id.localeCompare(b.id)
  );
}
