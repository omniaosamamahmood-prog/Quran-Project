export type AyahRef = {
  surahNumber: number;
  ayahNumber: number;
};

export function ayahKey(surahNumber: number, ayahNumber: number) {
  return `${surahNumber}:${ayahNumber}`;
}

export function uniqueAyahKeys(ayahs: AyahRef[]) {
  return [...new Set(ayahs.map((ayah) => ayahKey(ayah.surahNumber, ayah.ayahNumber)))];
}

/**
 * Progress is the share of goal ayahs that appear in the memorized set.
 * Overlapping units must already be collapsed into that set.
 */
export function goalProgress(goalKeys: string[], memorizedKeys: Iterable<string>) {
  const memorized = memorizedKeys instanceof Set ? memorizedKeys : new Set(memorizedKeys);
  const uniqueGoal = [...new Set(goalKeys)];
  const done = uniqueGoal.filter((key) => memorized.has(key)).length;
  const total = uniqueGoal.length;
  return {
    memorizedAyahs: done,
    totalAyahs: total,
    percent: total === 0 ? 0 : Math.round((done / total) * 100),
  };
}

export function compareAyah(a: AyahRef, b: AyahRef) {
  if (a.surahNumber !== b.surahNumber) {
    return a.surahNumber - b.surahNumber;
  }
  return a.ayahNumber - b.ayahNumber;
}

export function isAyahInSpan(
  ayah: AyahRef,
  start: AyahRef,
  end: AyahRef,
) {
  return compareAyah(ayah, start) >= 0 && compareAyah(ayah, end) <= 0;
}
