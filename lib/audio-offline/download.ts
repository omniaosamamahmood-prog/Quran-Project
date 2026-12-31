import { normalizeAudioUrl } from "@/lib/audio-url";
import {
  cacheAyahAudio,
  countCachedSurahAyahs,
  hasCachedAudioFile,
  listSurahDownloads,
  readCachedAyah,
  readSurahDownload,
  requestPersistentAudioStorage,
  writeSurahDownload,
} from "@/lib/audio-offline/store";
import { isQuotaExceededError, surahDownloadKey } from "@/lib/audio-offline/keys";
import type {
  SurahDownloadRecord,
  SurahDownloadState,
} from "@/lib/audio-offline/types";
import { getSurahAyahCount } from "@/lib/quran-nav";
import type { AyahAudioPayload } from "@/types/quran-audio";

const listeners = new Set<() => void>();
const activeDownloads = new Map<string, AbortController>();
const liveState = new Map<string, SurahDownloadState>();
const idleSnapshots = new Map<string, SurahDownloadState>();
const downloadedLists = new Map<string, SurahDownloadState[]>();
const emptyDownloadedList: SurahDownloadState[] = [];

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function sameDownloadState(left: SurahDownloadState, right: SurahDownloadState) {
  return (
    left.reciterId === right.reciterId &&
    left.surahNumber === right.surahNumber &&
    left.status === right.status &&
    left.completed === right.completed &&
    left.total === right.total &&
    left.error === right.error
  );
}

function setLiveState(state: SurahDownloadState) {
  const key = surahDownloadKey(state.reciterId, state.surahNumber);
  const current = liveState.get(key);
  if (current && sameDownloadState(current, state)) {
    return;
  }
  liveState.set(key, state);
  idleSnapshots.delete(key);
  emit();
}

export function subscribeSurahDownloads(onStoreChange: () => void) {
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

export function getSurahDownloadSnapshot(
  reciterId: string,
  surahNumber: number,
): SurahDownloadState {
  const key = surahDownloadKey(reciterId, surahNumber);
  const live = liveState.get(key);
  if (live) {
    return live;
  }
  const cachedIdle = idleSnapshots.get(key);
  if (cachedIdle) {
    return cachedIdle;
  }
  const idle: SurahDownloadState = {
    reciterId,
    surahNumber,
    status: "idle",
    completed: 0,
    total: getSurahAyahCount(surahNumber) ?? 0,
    error: null,
  };
  idleSnapshots.set(key, idle);
  return idle;
}

async function persistRecord(state: SurahDownloadState) {
  const record: SurahDownloadRecord = {
    key: surahDownloadKey(state.reciterId, state.surahNumber),
    reciterId: state.reciterId,
    surahNumber: state.surahNumber,
    ayahCount: state.total,
    completedAyahs: state.completed,
    status: state.status,
    error: state.error,
    updatedAt: new Date().toISOString(),
  };
  await writeSurahDownload(record);
}

async function fetchAyahPayload(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
  signal: AbortSignal,
): Promise<AyahAudioPayload> {
  const response = await fetch(
    `/api/quran/audio?surah=${surahNumber}&ayah=${ayahNumber}&reciter=${encodeURIComponent(reciterId)}`,
    { signal },
  );
  if (!response.ok) {
    throw new Error("payload-unavailable");
  }
  const data = (await response.json()) as AyahAudioPayload;
  const audioUrl = data.audioUrl ? normalizeAudioUrl(data.audioUrl) : null;
  if (!audioUrl) {
    throw new Error("payload-unavailable");
  }
  return { ...data, audioUrl };
}

export async function hydrateSurahDownloadState(
  reciterId: string,
  surahNumber: number,
): Promise<SurahDownloadState> {
  const total = getSurahAyahCount(surahNumber) ?? 0;
  const stored = await readSurahDownload(reciterId, surahNumber);
  const completed = await countCachedSurahAyahs(reciterId, surahNumber, total);
  const downloaded = total > 0 && completed === total;
  const state: SurahDownloadState = {
    reciterId,
    surahNumber,
    status: downloaded
      ? "downloaded"
      : stored?.status === "failed"
        ? "failed"
        : stored?.status === "downloading"
          ? "idle"
          : "idle",
    completed,
    total,
    error: downloaded ? null : stored?.error === "quota" ? "quota" : stored?.status === "failed" ? "failed" : null,
  };
  if (downloaded && stored?.status !== "downloaded") {
    await persistRecord(state);
  }
  setLiveState(state);
  return state;
}

export async function startSurahDownload(
  reciterId: string,
  surahNumber: number,
): Promise<void> {
  const total = getSurahAyahCount(surahNumber);
  if (!total) {
    return;
  }

  const key = surahDownloadKey(reciterId, surahNumber);
  activeDownloads.get(key)?.abort();
  const controller = new AbortController();
  activeDownloads.set(key, controller);

  await requestPersistentAudioStorage();

  let completed = await countCachedSurahAyahs(reciterId, surahNumber, total);
  setLiveState({
    reciterId,
    surahNumber,
    status: "downloading",
    completed,
    total,
    error: null,
  });
  await persistRecord(getSurahDownloadSnapshot(reciterId, surahNumber));

  try {
    for (let ayahNumber = 1; ayahNumber <= total; ayahNumber += 1) {
      if (controller.signal.aborted) {
        throw new DOMException("Download cancelled", "AbortError");
      }

      const alreadySaved =
        (await hasCachedAudioFile(surahNumber, ayahNumber, reciterId)) &&
        (await readCachedAyah(surahNumber, ayahNumber, reciterId));
      const payload = alreadySaved
        ? alreadySaved
        : await fetchAyahPayload(
            surahNumber,
            ayahNumber,
            reciterId,
            controller.signal,
          );
      const cached = alreadySaved
        ? alreadySaved
        : await cacheAyahAudio(payload, controller.signal);
      if (!cached) {
        throw new Error("cache-failed");
      }
      completed = await countCachedSurahAyahs(reciterId, surahNumber, total);
      setLiveState({
        reciterId,
        surahNumber,
        status: "downloading",
        completed,
        total,
        error: null,
      });
    }

    const finalState: SurahDownloadState = {
      reciterId,
      surahNumber,
      status: "downloaded",
      completed: total,
      total,
      error: null,
    };
    setLiveState(finalState);
    await persistRecord(finalState);
  } catch (error) {
    const cancelled =
      controller.signal.aborted ||
      (error instanceof DOMException && error.name === "AbortError");
    const completedNow = await countCachedSurahAyahs(
      reciterId,
      surahNumber,
      total,
    );
    const failedState: SurahDownloadState = {
      reciterId,
      surahNumber,
      status: cancelled ? "idle" : "failed",
      completed: completedNow,
      total,
      error: cancelled
        ? "cancelled"
        : isQuotaExceededError(error)
          ? "quota"
          : "failed",
    };
    setLiveState(failedState);
    await persistRecord(failedState);
  } finally {
    if (activeDownloads.get(key) === controller) {
      activeDownloads.delete(key);
    }
    await listDownloadedSurahs(reciterId);
  }
}

export function cancelSurahDownload(reciterId: string, surahNumber: number) {
  activeDownloads.get(surahDownloadKey(reciterId, surahNumber))?.abort();
}

export function cancelAllSurahDownloads() {
  for (const controller of activeDownloads.values()) {
    controller.abort();
  }
}

export async function refreshSurahDownloadsAfterStorageChange() {
  liveState.clear();
  idleSnapshots.clear();
  downloadedLists.clear();
  emit();
}

export function getDownloadedSurahListSnapshot(reciterId: string) {
  return downloadedLists.get(reciterId) ?? emptyDownloadedList;
}

export async function listDownloadedSurahs(reciterId: string) {
  const records = await listSurahDownloads(reciterId);
  const hydrated: SurahDownloadState[] = [];
  for (const record of records) {
    hydrated.push(
      await hydrateSurahDownloadState(record.reciterId, record.surahNumber),
    );
  }
  const downloaded = hydrated.filter((item) => item.status === "downloaded");
  downloadedLists.set(reciterId, downloaded);
  emit();
  return downloaded;
}
