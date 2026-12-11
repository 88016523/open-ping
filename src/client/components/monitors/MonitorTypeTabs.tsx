import { useEffect, type KeyboardEvent } from "react";
import { MONITOR_TYPES, type MonitorType } from "../../../shared/states";
import { monitorTypeLabel } from "../../lib/types";
import { activeMonitorType, monitorTypeCounts, type MonitorTypeFilter } from "../../lib/monitor-type-filter";

export function MonitorTypeTabs({
  id,
  panelId,
  items,
  value,
  onChange,
}: {
  id: string;
  panelId: string;
  items: readonly { type?: MonitorType }[];
  value: MonitorTypeFilter;
  onChange: (value: MonitorTypeFilter) => void;
}) {
  const counts = monitorTypeCounts(items);
  const types: MonitorTypeFilter[] = ["all", ...MONITOR_TYPES.filter((type) => counts[type] > 0)];
  const active = activeMonitorType(value, items);

  useEffect(() => {
    if (active !== value) onChange(active);
  }, [active, value, onChange]);

  if (items.length === 0) return null;

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = event.key === "ArrowRight" ? (index + 1) % types.length
      : event.key === "ArrowLeft" ? (index - 1 + types.length) % types.length
      : event.key === "Home" ? 0
      : event.key === "End" ? types.length - 1
      : null;
    if (next === null) return;
    event.preventDefault();
    onChange(types[next]!);
    const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[next]?.focus();
  }

  return (
    <div className="min-w-0 overflow-x-auto" role="tablist" aria-label="Filter monitors by type">
      <div className="flex w-max min-w-full gap-1 border-b border-line">
        {types.map((type, index) => (
          <button
            key={type}
            id={`${id}-${type}`}
            type="button"
            role="tab"
            aria-selected={active === type}
            aria-controls={panelId}
            tabIndex={active === type ? 0 : -1}
            onClick={() => onChange(type)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className="inline-flex shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-xs font-medium whitespace-nowrap text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-accent aria-selected:border-accent aria-selected:text-ink sm:text-sm"
          >
            <span>{type === "all" ? "All" : monitorTypeLabel(type)}</span>
            <span className="text-[11px] tabular-nums text-ink-faint">{type === "all" ? items.length : counts[type]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
