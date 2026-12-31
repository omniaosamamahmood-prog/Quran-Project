export type DayCount = {
  day: string;
  count: number;
};

function utcDayKey(iso: string) {
  return iso.slice(0, 10);
}

/** Last 7 UTC days, oldest first, including days with zero events. */
export function weeklyActivity(
  timestamps: string[],
  now: Date = new Date(),
): DayCount[] {
  const counts = new Map<string, number>();
  for (const stamp of timestamps) {
    const key = utcDayKey(stamp);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const days: DayCount[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset),
    );
    const key = date.toISOString().slice(0, 10);
    days.push({ day: key, count: counts.get(key) ?? 0 });
  }
  return days;
}

export function successRate(successes: number, attempts: number) {
  if (attempts <= 0) {
    return null;
  }
  return Math.round((successes / attempts) * 100);
}
