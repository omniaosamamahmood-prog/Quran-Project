import type { AyahAudioPayload } from "@/types/quran-audio";

export type CachedAyahRecord = AyahAudioPayload & {
  key: string;
  cachedAt: string;
  byteLength: number;
};

export type SurahDownloadStatus =
  | "idle"
  | "downloading"
  | "downloaded"
  | "failed";

export type SurahDownloadError = "failed" | "quota" | "cancelled" | null;

export type SurahDownloadRecord = {
  key: string;
  reciterId: string;
  surahNumber: number;
  ayahCount: number;
  completedAyahs: number;
  status: SurahDownloadStatus;
  error: SurahDownloadError;
  updatedAt: string;
};

export type SurahDownloadState = {
  reciterId: string;
  surahNumber: number;
  status: SurahDownloadStatus;
  completed: number;
  total: number;
  error: SurahDownloadError;
};

export type {
  AudioStorageInventory,
  CachedAudioFile,
  CachedAyahInventoryItem,
  DownloadedSurahInventoryItem,
  PartialSurahInventoryItem,
} from "@/lib/audio-offline/classify";
