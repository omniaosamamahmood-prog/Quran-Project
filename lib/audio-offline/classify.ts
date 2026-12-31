import { ayahCacheKey, surahDownloadKey } from "./keys.ts";
import { getSurahAyahCount } from "../quran-nav.ts";

export type CachedAudioFile = {
  reciterId: string;
  surahNumber: number;
  ayahNumber: number;
  byteLength: number;
  cacheUrl: string;
};

export type DownloadedSurahInventoryItem = {
  reciterId: string;
  surahNumber: number;
  savedAyahs: number;
  totalAyahs: number;
  byteLength: number;
  status: "downloaded";
};

export type CachedAyahInventoryItem = {
  reciterId: string;
  surahNumber: number;
  ayahNumber: number;
  byteLength: number;
};

export type PartialSurahInventoryItem = {
  reciterId: string;
  surahNumber: number;
  savedAyahs: number;
  totalAyahs: number;
  byteLength: number;
  status: "partial";
};

export type AudioStorageInventory = {
  totalBytes: number;
  downloadedSurahCount: number;
  individualAyahCount: number;
  reciterCount: number;
  downloadedSurahs: DownloadedSurahInventoryItem[];
  individualAyahs: CachedAyahInventoryItem[];
  partialSurahs: PartialSurahInventoryItem[];
};

export function formatAudioBytes(byteLength: number): string {
  if (!Number.isFinite(byteLength) || byteLength <= 0) {
    return "0 B";
  }
  if (byteLength < 1024) {
    return `${byteLength} B`;
  }
  if (byteLength < 1024 * 1024) {
    return `${(byteLength / 1024).toFixed(1)} KB`;
  }
  return `${(byteLength / (1024 * 1024)).toFixed(2)} MB`;
}

export function classifyAudioInventory(
  files: CachedAudioFile[],
): AudioStorageInventory {
  const unique = new Map<string, CachedAudioFile>();
  for (const file of files) {
    if (file.byteLength <= 0) {
      continue;
    }
    const key = ayahCacheKey(file.surahNumber, file.ayahNumber, file.reciterId);
    const existing = unique.get(key);
    if (!existing || file.byteLength > existing.byteLength) {
      unique.set(key, file);
    }
  }

  const grouped = new Map<string, CachedAudioFile[]>();
  for (const file of unique.values()) {
    const groupKey = surahDownloadKey(file.reciterId, file.surahNumber);
    const group = grouped.get(groupKey) ?? [];
    group.push(file);
    grouped.set(groupKey, group);
  }

  const downloadedSurahs: AudioStorageInventory["downloadedSurahs"] = [];
  const partialSurahs: AudioStorageInventory["partialSurahs"] = [];
  const individualAyahs: AudioStorageInventory["individualAyahs"] = [];
  const reciters = new Set<string>();
  let totalBytes = 0;

  for (const file of unique.values()) {
    totalBytes += file.byteLength;
    reciters.add(file.reciterId);
  }

  for (const group of grouped.values()) {
    const first = group[0];
    if (!first) {
      continue;
    }
    const totalAyahs = getSurahAyahCount(first.surahNumber) ?? 0;
    const savedAyahs = new Set(group.map((file) => file.ayahNumber)).size;
    const byteLength = group.reduce((sum, file) => sum + file.byteLength, 0);
    const complete =
      totalAyahs > 0 &&
      savedAyahs === totalAyahs &&
      group.every(
        (file) => file.ayahNumber >= 1 && file.ayahNumber <= totalAyahs,
      );

    if (complete) {
      downloadedSurahs.push({
        reciterId: first.reciterId,
        surahNumber: first.surahNumber,
        savedAyahs,
        totalAyahs,
        byteLength,
        status: "downloaded",
      });
      continue;
    }

    partialSurahs.push({
      reciterId: first.reciterId,
      surahNumber: first.surahNumber,
      savedAyahs,
      totalAyahs,
      byteLength,
      status: "partial",
    });
    for (const file of group) {
      individualAyahs.push({
        reciterId: file.reciterId,
        surahNumber: file.surahNumber,
        ayahNumber: file.ayahNumber,
        byteLength: file.byteLength,
      });
    }
  }

  downloadedSurahs.sort(
    (left, right) =>
      left.surahNumber - right.surahNumber ||
      left.reciterId.localeCompare(right.reciterId),
  );
  partialSurahs.sort(
    (left, right) =>
      left.surahNumber - right.surahNumber ||
      left.reciterId.localeCompare(right.reciterId),
  );
  individualAyahs.sort(
    (left, right) =>
      left.surahNumber - right.surahNumber ||
      left.ayahNumber - right.ayahNumber ||
      left.reciterId.localeCompare(right.reciterId),
  );

  return {
    totalBytes,
    downloadedSurahCount: downloadedSurahs.length,
    individualAyahCount: individualAyahs.length,
    reciterCount: reciters.size,
    downloadedSurahs,
    individualAyahs,
    partialSurahs,
  };
}
