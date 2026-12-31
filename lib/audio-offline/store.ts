import type { AyahAudioPayload } from "@/types/quran-audio";
import {
  AUDIO_DB_NAME,
  AUDIO_DB_VERSION,
  AUDIO_FILE_CACHE,
  AYAH_STORE,
  SURAH_STORE,
  audioCacheRequestUrl,
  ayahCacheKey,
  isQuotaExceededError,
  surahDownloadKey,
} from "@/lib/audio-offline/keys";
import type {
  CachedAyahRecord,
  SurahDownloadRecord,
} from "@/lib/audio-offline/types";

const objectUrlCache = new Map<string, string>();
const inflightWrites = new Map<string, Promise<CachedAyahRecord | null>>();

function canUseBrowserStorage(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof indexedDB !== "undefined" &&
    typeof caches !== "undefined"
  );
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(AUDIO_DB_NAME, AUDIO_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(AYAH_STORE)) {
        db.createObjectStore(AYAH_STORE, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(SURAH_STORE)) {
        db.createObjectStore(SURAH_STORE, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("idb-open"));
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("idb-request"));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("idb-abort"));
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("idb-error"));
  });
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const result = requestToPromise(run(store));
    const finished = transactionDone(transaction);
    const value = await result;
    await finished;
    return value;
  } finally {
    db.close();
  }
}

export async function requestPersistentAudioStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function readCachedAyah(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): Promise<CachedAyahRecord | null> {
  if (!canUseBrowserStorage()) {
    return null;
  }
  try {
    const record = await withStore<CachedAyahRecord | undefined>(
      AYAH_STORE,
      "readonly",
      (store) => store.get(ayahCacheKey(surahNumber, ayahNumber, reciterId)),
    );
    return record ?? null;
  } catch {
    return null;
  }
}

export async function hasCachedAudioFile(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): Promise<boolean> {
  if (!canUseBrowserStorage()) {
    return false;
  }
  try {
    const cache = await caches.open(AUDIO_FILE_CACHE);
    const match = await cache.match(
      audioCacheRequestUrl(surahNumber, ayahNumber, reciterId),
    );
    return Boolean(match);
  } catch {
    return false;
  }
}

export async function getCachedPlayableUrl(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): Promise<string | null> {
  const key = ayahCacheKey(surahNumber, ayahNumber, reciterId);
  const existing = objectUrlCache.get(key);
  if (existing) {
    return existing;
  }
  if (!canUseBrowserStorage()) {
    return null;
  }
  try {
    const cache = await caches.open(AUDIO_FILE_CACHE);
    const match = await cache.match(
      audioCacheRequestUrl(surahNumber, ayahNumber, reciterId),
    );
    if (!match) {
      return null;
    }
    const blob = await match.blob();
    if (blob.size === 0) {
      return null;
    }
    const objectUrl = URL.createObjectURL(blob);
    objectUrlCache.set(key, objectUrl);
    return objectUrl;
  } catch {
    return null;
  }
}

async function writeAyahRecord(record: CachedAyahRecord): Promise<void> {
  await withStore(AYAH_STORE, "readwrite", (store) => store.put(record));
}

export async function cacheAyahAudio(
  payload: AyahAudioPayload,
  signal?: AbortSignal,
): Promise<CachedAyahRecord | null> {
  const key = ayahCacheKey(
    payload.surahNumber,
    payload.ayahNumber,
    payload.reciterId,
  );
  const inflight = inflightWrites.get(key);
  if (inflight) {
    return inflight;
  }

  const write = (async () => {
    if (!canUseBrowserStorage()) {
      return null;
    }

    const alreadyCached = await hasCachedAudioFile(
      payload.surahNumber,
      payload.ayahNumber,
      payload.reciterId,
    );
    if (alreadyCached) {
      const existing = await readCachedAyah(
        payload.surahNumber,
        payload.ayahNumber,
        payload.reciterId,
      );
      if (existing) {
        return existing;
      }
      const record: CachedAyahRecord = {
        ...payload,
        key,
        cachedAt: new Date().toISOString(),
        byteLength: 0,
      };
      await writeAyahRecord(record);
      return record;
    }

    const response = await fetch(payload.audioUrl, {
      mode: "cors",
      credentials: "omit",
      signal,
    });
    if (!response.ok) {
      throw new Error("audio-fetch-failed");
    }

    const blob = await response.blob();
    if (blob.size === 0) {
      throw new Error("audio-empty");
    }

    const cache = await caches.open(AUDIO_FILE_CACHE);
    await cache.put(
      audioCacheRequestUrl(
        payload.surahNumber,
        payload.ayahNumber,
        payload.reciterId,
      ),
      new Response(blob, {
        headers: {
          "Content-Type": blob.type || "audio/mpeg",
          "Content-Length": String(blob.size),
        },
      }),
    );

    const record: CachedAyahRecord = {
      ...payload,
      key,
      cachedAt: new Date().toISOString(),
      byteLength: blob.size,
    };
    await writeAyahRecord(record);
    return record;
  })()
    .catch((error) => {
      if (signal?.aborted) {
        throw error;
      }
      if (isQuotaExceededError(error)) {
        throw error;
      }
      return null;
    })
    .finally(() => {
      inflightWrites.delete(key);
    });

  inflightWrites.set(key, write);
  return write;
}

export async function readSurahDownload(
  reciterId: string,
  surahNumber: number,
): Promise<SurahDownloadRecord | null> {
  if (!canUseBrowserStorage()) {
    return null;
  }
  try {
    const record = await withStore<SurahDownloadRecord | undefined>(
      SURAH_STORE,
      "readonly",
      (store) => store.get(surahDownloadKey(reciterId, surahNumber)),
    );
    return record ?? null;
  } catch {
    return null;
  }
}

export async function writeSurahDownload(
  record: SurahDownloadRecord,
): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  await withStore(SURAH_STORE, "readwrite", (store) => store.put(record));
}

export async function listSurahDownloads(
  reciterId?: string,
): Promise<SurahDownloadRecord[]> {
  if (!canUseBrowserStorage()) {
    return [];
  }
  try {
    return await listSurahDownloadsOrThrow(reciterId);
  } catch {
    return [];
  }
}

export async function listSurahDownloadsOrThrow(
  reciterId?: string,
): Promise<SurahDownloadRecord[]> {
  if (!canUseBrowserStorage()) {
    return [];
  }
  const records = await withStore<SurahDownloadRecord[]>(
    SURAH_STORE,
    "readonly",
    (store) => store.getAll(),
  );
  return records
    .filter((record) => (reciterId ? record.reciterId === reciterId : true))
    .sort((left, right) => left.surahNumber - right.surahNumber);
}

export async function countCachedSurahAyahs(
  reciterId: string,
  surahNumber: number,
  ayahCount: number,
): Promise<number> {
  let count = 0;
  for (let ayah = 1; ayah <= ayahCount; ayah += 1) {
    if (await hasCachedAudioFile(surahNumber, ayah, reciterId)) {
      count += 1;
    }
  }
  return count;
}

export function revokeCachedObjectUrl(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
) {
  const key = ayahCacheKey(surahNumber, ayahNumber, reciterId);
  const objectUrl = objectUrlCache.get(key);
  if (!objectUrl) {
    return;
  }
  URL.revokeObjectURL(objectUrl);
  objectUrlCache.delete(key);
}

export function revokeAllCachedObjectUrls() {
  for (const objectUrl of objectUrlCache.values()) {
    URL.revokeObjectURL(objectUrl);
  }
  objectUrlCache.clear();
}

export async function listCachedAyahRecords(): Promise<CachedAyahRecord[]> {
  if (!canUseBrowserStorage()) {
    return [];
  }
  return withStore<CachedAyahRecord[]>(AYAH_STORE, "readonly", (store) =>
    store.getAll(),
  );
}

export async function writeCachedAyahRecord(
  record: CachedAyahRecord,
): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  await writeAyahRecord(record);
}

export async function deleteCachedAyahRecord(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  await withStore(AYAH_STORE, "readwrite", (store) =>
    store.delete(ayahCacheKey(surahNumber, ayahNumber, reciterId)),
  );
}

export async function deleteSurahDownloadRecord(
  reciterId: string,
  surahNumber: number,
): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  await withStore(SURAH_STORE, "readwrite", (store) =>
    store.delete(surahDownloadKey(reciterId, surahNumber)),
  );
}

export async function clearAudioMetadata(): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  await withStore(AYAH_STORE, "readwrite", (store) => store.clear());
  await withStore(SURAH_STORE, "readwrite", (store) => store.clear());
}

export async function deleteCachedAudioFile(
  surahNumber: number,
  ayahNumber: number,
  reciterId: string,
): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  const cache = await caches.open(AUDIO_FILE_CACHE);
  await cache.delete(audioCacheRequestUrl(surahNumber, ayahNumber, reciterId));
  revokeCachedObjectUrl(surahNumber, ayahNumber, reciterId);
}

export async function deleteCachedAudioFileByUrl(cacheUrl: string): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  const cache = await caches.open(AUDIO_FILE_CACHE);
  await cache.delete(cacheUrl);
}

export async function deleteAllCachedAudioFiles(): Promise<void> {
  if (!canUseBrowserStorage()) {
    return;
  }
  await caches.delete(AUDIO_FILE_CACHE);
  revokeAllCachedObjectUrls();
}

export async function listCachedAudioFiles(): Promise<
  Array<{ cacheUrl: string; byteLength: number }>
> {
  if (!canUseBrowserStorage()) {
    return [];
  }
  const cache = await caches.open(AUDIO_FILE_CACHE);
  const requests = await cache.keys();
  const files: Array<{ cacheUrl: string; byteLength: number }> = [];
  for (const request of requests) {
    const match = await cache.match(request);
    if (!match) {
      continue;
    }
    const blob = await match.blob();
    files.push({ cacheUrl: request.url, byteLength: blob.size });
  }
  return files;
}
