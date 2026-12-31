export type AdhkarDayPeriod = "morning" | "evening";

/**
 * Morning Adhkar from 04:00 through 14:59 local time.
 * Evening Adhkar covers the rest of the day, including late night.
 */
export function adhkarPeriodFromHour(hour: number): AdhkarDayPeriod {
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    return "morning";
  }
  return hour >= 4 && hour < 15 ? "morning" : "evening";
}

export function adhkarPeriodFromDate(date: Date = new Date()): AdhkarDayPeriod {
  return adhkarPeriodFromHour(date.getHours());
}
