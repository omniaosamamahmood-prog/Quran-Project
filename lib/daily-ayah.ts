/** Stable index for the UTC calendar day. Same ayah all day, next ayah tomorrow. */
export function dailyAyahIndex(ayahCount: number, date: Date = new Date()): number {
  if (!Number.isInteger(ayahCount) || ayahCount <= 0) {
    return 0;
  }

  const utcDay = Math.floor(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) /
      86_400_000,
  );
  return ((utcDay % ayahCount) + ayahCount) % ayahCount;
}
