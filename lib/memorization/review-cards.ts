import { getAyah, getPageForAyah } from "@/lib/quran";
import { ayahKey } from "@/lib/memorization/goal-progress";
import { loadAyahPerformance } from "@/lib/memorization/dashboard";
import { listMemorizations, resolveMemorizationUnit } from "@/lib/memorization";
import { listDueReviews } from "@/lib/review";
import type { MemorizationUnitType } from "@/types/memorization";

export type AyahSessionCard = {
  key: string;
  reviewId: number | null;
  memorizationId: number | null;
  unitType: MemorizationUnitType | "ayah";
  titleSurahName: string;
  surahNumber: number;
  ayahNumber: number;
  text: string;
  bismillah?: string;
  mushafHref: string;
};

function mushafHref(surahNumber: number, ayahNumber: number) {
  const pageNumber = getPageForAyah(surahNumber, ayahNumber);
  return pageNumber
    ? `/quran/page/${pageNumber}#ayah-${surahNumber}-${ayahNumber}`
    : `/quran/${surahNumber}#ayah-${ayahNumber}`;
}

function cardFromAyah(
  surahNumber: number,
  ayahNumber: number,
  memorizationId: number | null,
  unitType: MemorizationUnitType | "ayah",
  reviewId: number | null = null,
): AyahSessionCard | null {
  const ayah = getAyah(surahNumber, ayahNumber);
  if (!ayah) {
    return null;
  }
  return {
    key: ayahKey(surahNumber, ayahNumber),
    reviewId,
    memorizationId,
    unitType,
    titleSurahName: ayah.surahName,
    surahNumber,
    ayahNumber,
    text: ayah.text,
    bismillah: ayah.bismillah,
    mushafHref: mushafHref(surahNumber, ayahNumber),
  };
}

/**
 * Due review cards, one per ayah.
 * Existing unit due dates still bring every ayah of that unit into the session.
 * Ayahs with their own earlier schedule are added when their unit is memorized.
 */
export async function listDueAyahCards(now: Date = new Date()): Promise<AyahSessionCard[]> {
  const dueUnits = await listDueReviews(now);
  const cards: AyahSessionCard[] = [];
  const seen = new Set<string>();

  for (const item of dueUnits) {
    const resolved = resolveMemorizationUnit({
      unit_type: item.unitType,
      surah_number: item.surahNumber,
      start_ayah_number: item.startAyahNumber,
      end_ayah_number: item.endAyahNumber,
      page_number: item.pageNumber,
    });
    if (!resolved) continue;
    for (const ayah of resolved.ayahs) {
      const key = ayahKey(ayah.surahNumber, ayah.ayahNumber);
      if (seen.has(key)) continue;
      seen.add(key);
      const card = cardFromAyah(
        ayah.surahNumber,
        ayah.ayahNumber,
        item.memorizationId,
        item.unitType,
        item.reviewId,
      );
      if (card) cards.push(card);
    }
  }

  const [rows, performance] = await Promise.all([
    listMemorizations(),
    loadAyahPerformance(),
  ]);
  if (!performance.ok || !performance.schemaReady) {
    return cards;
  }

  const memorizedUnits = rows.filter((row) => row.status === "memorized");
  const nowMs = now.getTime();

  for (const row of performance.rows) {
    if (!row.next_review_at || new Date(row.next_review_at).getTime() > nowMs) {
      continue;
    }
    const key = ayahKey(row.surah_number, row.ayah_number);
    if (seen.has(key)) continue;

    const owner = memorizedUnits.find((unit) => {
      const resolved = resolveMemorizationUnit(unit);
      return resolved?.ayahs.some(
        (ayah) =>
          ayah.surahNumber === row.surah_number &&
          ayah.ayahNumber === row.ayah_number,
      );
    });
    if (!owner) continue;

    seen.add(key);
    const card = cardFromAyah(
      row.surah_number,
      row.ayah_number,
      owner.id,
      owner.unit_type,
    );
    if (card) cards.push(card);
  }

  return cards;
}
