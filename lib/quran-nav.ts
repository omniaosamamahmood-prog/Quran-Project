/**
 * Client-safe Mushaf order helpers.
 * Counts come from the local Quran dataset metadata. This module never
 * stores or rewrites Quran text.
 */
export const SURAH_AYAH_COUNTS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111,
  110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45,
  83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55,
  78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20,
  56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21,
  11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
] as const;

export type AyahRef = {
  surahNumber: number;
  ayahNumber: number;
};

export function getSurahAyahCount(surahNumber: number): number | null {
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    return null;
  }
  return SURAH_AYAH_COUNTS[surahNumber - 1] ?? null;
}

export function isValidAyahRef(
  surahNumber: number,
  ayahNumber: number,
): boolean {
  const count = getSurahAyahCount(surahNumber);
  return count != null && Number.isInteger(ayahNumber) && ayahNumber >= 1 && ayahNumber <= count;
}

export function getAdjacentAyahRef(
  surahNumber: number,
  ayahNumber: number,
  direction: "next" | "previous",
): AyahRef | null {
  if (!isValidAyahRef(surahNumber, ayahNumber)) {
    return null;
  }

  if (direction === "next") {
    const count = getSurahAyahCount(surahNumber);
    if (count != null && ayahNumber < count) {
      return { surahNumber, ayahNumber: ayahNumber + 1 };
    }
    if (surahNumber >= 114) {
      return null;
    }
    return { surahNumber: surahNumber + 1, ayahNumber: 1 };
  }

  if (ayahNumber > 1) {
    return { surahNumber, ayahNumber: ayahNumber - 1 };
  }
  if (surahNumber <= 1) {
    return null;
  }
  const previousCount = getSurahAyahCount(surahNumber - 1);
  if (previousCount == null) {
    return null;
  }
  return { surahNumber: surahNumber - 1, ayahNumber: previousCount };
}
