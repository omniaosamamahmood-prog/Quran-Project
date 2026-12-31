/** HAVE_FUTURE_DATA: the browser can start playback without waiting on the network. */
export const AUDIO_READY_TO_PLAY = 3;

export function audioPayloadCacheKey(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): string {
  return `${surahNumber}:${ayahNumber}:${reciterId}`;
}

export function adjacentCacheKey(
  surahNumber: number,
  ayahNumber: number,
  direction: "next" | "previous",
): string {
  return `${surahNumber}:${ayahNumber}:${direction}`;
}

export function sameAyah(
  left: { surahNumber: number; ayahNumber: number } | null | undefined,
  right: { surahNumber: number; ayahNumber: number } | null | undefined,
): boolean {
  return Boolean(
    left &&
      right &&
      left.surahNumber === right.surahNumber &&
      left.ayahNumber === right.ayahNumber,
  );
}

export function preparedTrackMatches(
  prepared: {
    surahNumber: number;
    ayahNumber: number;
    reciterId: string;
  } | null,
  expected: {
    surahNumber: number;
    ayahNumber: number;
    reciterId: string;
  },
): boolean {
  return Boolean(
    prepared &&
      prepared.surahNumber === expected.surahNumber &&
      prepared.ayahNumber === expected.ayahNumber &&
      prepared.reciterId === expected.reciterId,
  );
}

export function canStartBufferedAudio(readyState: number): boolean {
  return readyState >= AUDIO_READY_TO_PLAY;
}
