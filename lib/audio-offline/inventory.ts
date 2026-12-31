import {
  ayahCacheKey,
  parseAudioCacheRequestUrl,
  surahDownloadKey,
} from "@/lib/audio-offline/keys";
import {
  clearAudioMetadata,
  deleteAllCachedAudioFiles,
  deleteCachedAudioFile,
  deleteCachedAudioFileByUrl,
  deleteCachedAyahRecord,
  deleteSurahDownloadRecord,
  listCachedAudioFiles,
  listCachedAyahRecords,
  listSurahDownloadsOrThrow,
  writeCachedAyahRecord,
  writeSurahDownload,
} from "@/lib/audio-offline/store";
import type {
  AudioStorageInventory,
  CachedAudioFile,
  CachedAyahRecord,
  SurahDownloadRecord,
} from "@/lib/audio-offline/types";
import {
  classifyAudioInventory,
  formatAudioBytes,
} from "@/lib/audio-offline/classify";
import { getSurahAyahCount } from "@/lib/quran-nav";
import { V1_RECITERS } from "@/types/quran-audio";

export { classifyAudioInventory, formatAudioBytes };

function reciterNames(reciterId: string) {
  const reciter = V1_RECITERS.find((item) => item.id === reciterId);
  return {
    reciterNameAr: reciter?.nameAr ?? reciterId,
    reciterNameEn: reciter?.nameEn ?? reciterId,
  };
}

async function repairAudioStorage(): Promise<CachedAudioFile[]> {
  const rawFiles = await listCachedAudioFiles();
  const records = await listCachedAyahRecords();
  const recordsByKey = new Map(records.map((record) => [record.key, record]));
  const filesByKey = new Map<string, CachedAudioFile>();
  const duplicateUrls: string[] = [];

  for (const raw of rawFiles) {
    const parsed = parseAudioCacheRequestUrl(raw.cacheUrl);
    if (!parsed || raw.byteLength <= 0) {
      duplicateUrls.push(raw.cacheUrl);
      continue;
    }
    const key = ayahCacheKey(
      parsed.surahNumber,
      parsed.ayahNumber,
      parsed.reciterId,
    );
    const next: CachedAudioFile = {
      reciterId: parsed.reciterId,
      surahNumber: parsed.surahNumber,
      ayahNumber: parsed.ayahNumber,
      byteLength: raw.byteLength,
      cacheUrl: raw.cacheUrl,
    };
    const existing = filesByKey.get(key);
    if (!existing) {
      filesByKey.set(key, next);
      continue;
    }
    if (next.byteLength > existing.byteLength) {
      duplicateUrls.push(existing.cacheUrl);
      filesByKey.set(key, next);
    } else {
      duplicateUrls.push(next.cacheUrl);
    }
  }

  for (const cacheUrl of duplicateUrls) {
    await deleteCachedAudioFileByUrl(cacheUrl);
  }

  for (const record of records) {
    if (!filesByKey.has(record.key)) {
      await deleteCachedAyahRecord(
        record.surahNumber,
        record.ayahNumber,
        record.reciterId,
      );
    }
  }

  for (const file of filesByKey.values()) {
    const key = ayahCacheKey(file.surahNumber, file.ayahNumber, file.reciterId);
    const existing = recordsByKey.get(key);
    if (existing && existing.byteLength === file.byteLength) {
      continue;
    }
    const names = reciterNames(file.reciterId);
    const record: CachedAyahRecord = {
      key,
      surahNumber: file.surahNumber,
      ayahNumber: file.ayahNumber,
      verseKey: existing?.verseKey ?? `${file.surahNumber}:${file.ayahNumber}`,
      surahName: existing?.surahName ?? "",
      ayahText: existing?.ayahText ?? "",
      reciterId: file.reciterId,
      reciterNameAr: existing?.reciterNameAr ?? names.reciterNameAr,
      reciterNameEn: existing?.reciterNameEn ?? names.reciterNameEn,
      audioUrl: existing?.audioUrl ?? "",
      cachedAt: existing?.cachedAt ?? new Date().toISOString(),
      byteLength: file.byteLength,
    };
    await writeCachedAyahRecord(record);
  }

  const downloads = await listSurahDownloadsOrThrow();
  const downloadsByKey = new Map(downloads.map((record) => [record.key, record]));
  const seenSurahs = new Set<string>();

  for (const file of filesByKey.values()) {
    const key = surahDownloadKey(file.reciterId, file.surahNumber);
    if (seenSurahs.has(key)) {
      continue;
    }
    seenSurahs.add(key);
    const total = getSurahAyahCount(file.surahNumber) ?? 0;
    let saved = 0;
    for (let ayah = 1; ayah <= total; ayah += 1) {
      if (filesByKey.has(ayahCacheKey(file.surahNumber, ayah, file.reciterId))) {
        saved += 1;
      }
    }
    const existing = downloadsByKey.get(key);
    const complete = total > 0 && saved === total;
    const record: SurahDownloadRecord = {
      key,
      reciterId: file.reciterId,
      surahNumber: file.surahNumber,
      ayahCount: total,
      completedAyahs: saved,
      status: complete
        ? "downloaded"
        : existing?.status === "failed"
          ? "failed"
          : "idle",
      error: complete ? null : existing?.error === "quota" ? "quota" : existing?.status === "failed" ? "failed" : null,
      updatedAt: new Date().toISOString(),
    };
    await writeSurahDownload(record);
  }

  for (const download of downloads) {
    if (!seenSurahs.has(download.key)) {
      await deleteSurahDownloadRecord(download.reciterId, download.surahNumber);
    }
  }

  return [...filesByKey.values()];
}

export async function loadAudioStorageInventory(): Promise<AudioStorageInventory> {
  const files = await repairAudioStorage();
  return classifyAudioInventory(files);
}

export async function deleteCachedAyahAudio(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): Promise<void> {
  await deleteCachedAudioFile(surahNumber, ayahNumber, reciterId);
  await deleteCachedAyahRecord(surahNumber, ayahNumber, reciterId);
}

export async function deleteDownloadedSurahAudio(
  reciterId: string,
  surahNumber: number,
): Promise<void> {
  const total = getSurahAyahCount(surahNumber) ?? 0;
  for (let ayahNumber = 1; ayahNumber <= total; ayahNumber += 1) {
    await deleteCachedAyahAudio(surahNumber, ayahNumber, reciterId);
  }
  await deleteSurahDownloadRecord(reciterId, surahNumber);
}

export async function deleteAllManagedAudio(): Promise<void> {
  await deleteAllCachedAudioFiles();
  await clearAudioMetadata();
}
