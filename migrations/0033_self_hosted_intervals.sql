-- Existing self-hosted polled monitors ran every 12 minutes. Move only those
-- defaults to the new 10-minute default; custom intervals and heartbeats stay.
-- Bring active monitors' due time forward when their last check makes the
-- shorter interval due sooner. Off-hours and maintenance wakeups stay intact.
UPDATE monitor_state
SET next_check_at = MIN(
  COALESCE(next_check_at, last_checked_at + 600000),
  last_checked_at + 600000
)
WHERE last_checked_at IS NOT NULL
  AND state NOT IN ('scheduled_off', 'maintenance', 'paused')
  AND monitor_id IN (
    SELECT id FROM monitors
    WHERE type <> 'heartbeat' AND interval_seconds = 720
      AND enabled = 1 AND paused = 0
  );

UPDATE monitors
SET interval_seconds = 600
WHERE type <> 'heartbeat' AND interval_seconds = 720;
