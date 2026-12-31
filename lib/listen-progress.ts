import { isValidAyahRef } from "./quran-nav.ts";
import { V1_RECITERS } from "../types/quran-audio.ts";

export const LISTEN_PROGRESS_STORAGE_KEY = "quran-companion.listenProgress";
export const LISTEN_PROGRESS_EVENT = "quran-companion-listen-progress";

export type ListenProgress = {
  surahNumber: number;
  ayahNumber: number;
  reciterId: string;
  updatedAt: string;
};

export function parseListenProgress(value: unknown): ListenProgress | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;
  const surahNumber = record.surahNumber;
  const ayahNumber = record.ayahNumber;
  const reciterId = record.reciterId;
  const updatedAt = record.updatedAt;

  if (
    typeof surahNumber !== "number" ||
    typeof ayahNumber !== "number" ||
    typeof reciterId !== "string" ||
    typeof updatedAt !== "string"
  ) {
    return null;
  }

  if (!isValidAyahRef(surahNumber, ayahNumber)) {
    return null;
  }

  if (!V1_RECITERS.some((reciter) => reciter.id === reciterId)) {
    return null;
  }

  if (Number.isNaN(Date.parse(updatedAt))) {
    return null;
  }

  return { surahNumber, ayahNumber, reciterId, updatedAt };
}

export function readListenProgress(): ListenProgress | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(LISTEN_PROGRESS_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return parseListenProgress(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function writeListenProgress(input: {
  surahNumber: number;
  ayahNumber: number;
  reciterId: string;
}): ListenProgress | null {
  const progress = parseListenProgress({
    ...input,
    updatedAt: new Date().toISOString(),
  });

  if (!progress || typeof window === "undefined") {
    return progress;
  }

  try {
    window.localStorage.setItem(
      LISTEN_PROGRESS_STORAGE_KEY,
      JSON.stringify(progress),
    );
    window.dispatchEvent(new Event(LISTEN_PROGRESS_EVENT));
  } catch {
    // Private mode or quota errors should not interrupt playback.
  }

  return progress;
}
