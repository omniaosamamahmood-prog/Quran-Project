import { normalizeAudioUrl } from "@/lib/audio-url";
import {
  getCachedPlayableUrl,
  readCachedAyah,
} from "@/lib/audio-offline/store";
import { isDeviceOffline } from "@/lib/pwa/offline";
import type { AyahAudioPayload } from "@/types/quran-audio";

export type AudioResolveFailure = "offline" | "uncached" | "unavailable";

export type ResolvedAudio =
  | { ok: true; data: AyahAudioPayload; fromCache: boolean }
  | { ok: false; reason: AudioResolveFailure };

function toPayload(record: AyahAudioPayload): AyahAudioPayload {
  return {
    surahNumber: record.surahNumber,
    ayahNumber: record.ayahNumber,
    verseKey: record.verseKey,
    surahName: record.surahName,
    ayahText: record.ayahText,
    reciterId: record.reciterId,
    reciterNameAr: record.reciterNameAr,
    reciterNameEn: record.reciterNameEn,
    audioUrl: record.audioUrl,
  };
}

export async function resolveAyahAudio(input: {
  surahNumber: number;
  ayahNumber: number;
  reciterId: string;
  fetchNetworkPayload: () => Promise<AyahAudioPayload | null>;
}): Promise<ResolvedAudio> {
  const cachedRecord = await readCachedAyah(
    input.surahNumber,
    input.ayahNumber,
    input.reciterId,
  );
  const cachedUrl = await getCachedPlayableUrl(
    input.surahNumber,
    input.ayahNumber,
    input.reciterId,
  );

  if (cachedUrl) {
    if (cachedRecord && cachedRecord.reciterId === input.reciterId) {
      return {
        ok: true,
        fromCache: true,
        data: {
          ...toPayload(cachedRecord),
          audioUrl: cachedUrl,
        },
      };
    }

    if (!isDeviceOffline()) {
      try {
        const networkPayload = await input.fetchNetworkPayload();
        if (networkPayload) {
          const audioUrl = normalizeAudioUrl(networkPayload.audioUrl);
          if (audioUrl) {
            return {
              ok: true,
              fromCache: true,
              data: { ...networkPayload, audioUrl: cachedUrl },
            };
          }
        }
      } catch {
        // Fall through and play the saved file with the details already known.
      }
    }

    return {
      ok: true,
      fromCache: true,
      data: {
        surahNumber: input.surahNumber,
        ayahNumber: input.ayahNumber,
        verseKey: `${input.surahNumber}:${input.ayahNumber}`,
        surahName: cachedRecord?.surahName ?? "",
        ayahText: cachedRecord?.ayahText ?? "",
        reciterId: input.reciterId,
        reciterNameAr: cachedRecord?.reciterNameAr ?? "",
        reciterNameEn: cachedRecord?.reciterNameEn ?? "",
        audioUrl: cachedUrl,
      },
    };
  }

  if (isDeviceOffline()) {
    return { ok: false, reason: "uncached" };
  }

  try {
    const networkPayload = await input.fetchNetworkPayload();
    if (!networkPayload) {
      return { ok: false, reason: "unavailable" };
    }
    const audioUrl = normalizeAudioUrl(networkPayload.audioUrl);
    if (!audioUrl) {
      return { ok: false, reason: "unavailable" };
    }
    return {
      ok: true,
      fromCache: false,
      data: { ...networkPayload, audioUrl },
    };
  } catch {
    if (isDeviceOffline()) {
      return { ok: false, reason: "uncached" };
    }
    return { ok: false, reason: "unavailable" };
  }
}
