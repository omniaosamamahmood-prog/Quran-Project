import {
  getAyah,
  getAyahRange,
  getJuzByNumber,
  getJuzSummaries,
  getQuranPage,
  getSurahByNumber,
} from "@/lib/quran";
import {
  ayahKey,
  compareAyah,
  type AyahRef,
} from "@/lib/memorization/goal-progress";
import type { MemorizationRow } from "@/types/memorization";

export function ayahsInSpan(start: AyahRef, end: AyahRef): AyahRef[] {
  if (compareAyah(start, end) > 0) {
    return [];
  }

  const ayahs: AyahRef[] = [];
  for (let surahNumber = start.surahNumber; surahNumber <= end.surahNumber; surahNumber += 1) {
    const surah = getSurahByNumber(surahNumber);
    if (!surah) {
      return [];
    }
    const from = surahNumber === start.surahNumber ? start.ayahNumber : 1;
    const to = surahNumber === end.surahNumber ? end.ayahNumber : surah.ayahs.length;
    for (let ayahNumber = from; ayahNumber <= to; ayahNumber += 1) {
      if (!getAyah(surahNumber, ayahNumber)) {
        return [];
      }
      ayahs.push({ surahNumber, ayahNumber });
    }
  }
  return ayahs;
}

export function juzSpan(juzNumber: number): { start: AyahRef; end: AyahRef } | null {
  const start = getJuzByNumber(juzNumber);
  if (!start) {
    return null;
  }
  const next = getJuzSummaries().find((juz) => juz.number === juzNumber + 1);
  if (!next) {
    return {
      start: { surahNumber: start.startSurah, ayahNumber: start.startAyah },
      end: { surahNumber: 114, ayahNumber: 6 },
    };
  }

  const previous = previousAyah(next.startSurah, next.startAyah);
  if (!previous) {
    return null;
  }
  return {
    start: { surahNumber: start.startSurah, ayahNumber: start.startAyah },
    end: previous,
  };
}

function previousAyah(surahNumber: number, ayahNumber: number): AyahRef | null {
  if (ayahNumber > 1) {
    return { surahNumber, ayahNumber: ayahNumber - 1 };
  }
  const previousSurah = getSurahByNumber(surahNumber - 1);
  if (!previousSurah) {
    return null;
  }
  return {
    surahNumber: previousSurah.number,
    ayahNumber: previousSurah.ayahs.length,
  };
}

export function surahSpan(surahNumber: number): { start: AyahRef; end: AyahRef } | null {
  const surah = getSurahByNumber(surahNumber);
  if (!surah || surah.ayahs.length === 0) {
    return null;
  }
  return {
    start: { surahNumber, ayahNumber: 1 },
    end: { surahNumber, ayahNumber: surah.ayahs.length },
  };
}

/** Ayahs covered by one existing unit. Page units expand from the Mushaf page. */
export function ayahsCoveredByUnit(
  row: Pick<
    MemorizationRow,
    | "unit_type"
    | "surah_number"
    | "start_ayah_number"
    | "end_ayah_number"
    | "page_number"
  >,
): AyahRef[] {
  if (row.unit_type === "page") {
    const page = row.page_number == null ? undefined : getQuranPage(row.page_number);
    if (!page) {
      return [];
    }
    return page.ayahs.map((ayah) => ({
      surahNumber: ayah.surahNumber,
      ayahNumber: ayah.ayahNumber,
    }));
  }

  const end = row.end_ayah_number ?? row.start_ayah_number;
  if (row.unit_type === "ayah" || end === row.start_ayah_number) {
    return getAyah(row.surah_number, row.start_ayah_number)
      ? [{ surahNumber: row.surah_number, ayahNumber: row.start_ayah_number }]
      : [];
  }

  const range = getAyahRange(row.surah_number, row.start_ayah_number, end);
  if (!range) {
    return [];
  }
  return range.map((ayah) => ({
    surahNumber: ayah.surahNumber,
    ayahNumber: ayah.ayahNumber,
  }));
}

export function keysCoveredByUnits(
  rows: Array<
    Pick<
      MemorizationRow,
      | "unit_type"
      | "surah_number"
      | "start_ayah_number"
      | "end_ayah_number"
      | "page_number"
      | "status"
    >
  >,
  status?: "learning" | "memorized",
) {
  const keys = new Set<string>();
  for (const row of rows) {
    if (status && row.status !== status) {
      continue;
    }
    for (const ayah of ayahsCoveredByUnit(row)) {
      keys.add(ayahKey(ayah.surahNumber, ayah.ayahNumber));
    }
  }
  return keys;
}
