/** Persistent audio files. Kept outside the PWA versioned caches. */
export const AUDIO_FILE_CACHE = "quran-audio-files-v1";
export const AUDIO_DB_NAME = "quran-companion-audio";
export const AUDIO_DB_VERSION = 1;
export const AYAH_STORE = "ayahs";
export const SURAH_STORE = "surahs";

export function ayahCacheKey(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): string {
  return `${surahNumber}:${ayahNumber}:${reciterId}`;
}

export function surahDownloadKey(reciterId: string, surahNumber: number): string {
  return `${reciterId}:${surahNumber}`;
}

export function audioCacheRequestUrl(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): string {
  return `https://quran-audio.local/${encodeURIComponent(reciterId)}/${surahNumber}/${ayahNumber}`;
}

export function parseAudioCacheRequestUrl(url: string): {
  reciterId: string;
  surahNumber: number;
  ayahNumber: number;
} | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "quran-audio.local") {
      return null;
    }
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length !== 3) {
      return null;
    }
    const reciterId = decodeURIComponent(parts[0] ?? "");
    const surahNumber = Number(parts[1]);
    const ayahNumber = Number(parts[2]);
    if (
      !reciterId ||
      !Number.isInteger(surahNumber) ||
      !Number.isInteger(ayahNumber)
    ) {
      return null;
    }
    return { reciterId, surahNumber, ayahNumber };
  } catch {
    return null;
  }
}

export function isQuotaExceededError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const name = "name" in error ? String(error.name) : "";
  const code = "code" in error ? Number(error.code) : NaN;
  return name === "QuotaExceededError" || code === 22;
}
