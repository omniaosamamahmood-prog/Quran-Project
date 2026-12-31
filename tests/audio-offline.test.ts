import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  audioCacheRequestUrl,
  ayahCacheKey,
  isQuotaExceededError,
  parseAudioCacheRequestUrl,
  surahDownloadKey,
} from "../lib/audio-offline/keys.ts";
import {
  classifyAudioInventory,
  formatAudioBytes,
} from "../lib/audio-offline/classify.ts";
import {
  getAdjacentAyahRef,
  getSurahAyahCount,
  isValidAyahRef,
} from "../lib/quran-nav.ts";

describe("offline audio keys", () => {
  it("identifies cached ayahs by surah, ayah, and reciter", () => {
    assert.equal(ayahCacheKey(1, 2, "7"), "1:2:7");
    assert.notEqual(ayahCacheKey(1, 2, "7"), ayahCacheKey(1, 2, "6"));
    assert.notEqual(
      audioCacheRequestUrl(1, 2, "7"),
      audioCacheRequestUrl(1, 2, "6"),
    );
  });

  it("identifies a downloaded surah by reciter and surah number", () => {
    assert.equal(surahDownloadKey("7", 1), "7:1");
    assert.notEqual(surahDownloadKey("7", 1), surahDownloadKey("6", 1));
  });

  it("recognizes storage quota failures", () => {
    assert.equal(isQuotaExceededError({ name: "QuotaExceededError" }), true);
    assert.equal(isQuotaExceededError({ code: 22 }), true);
    assert.equal(isQuotaExceededError(new Error("network")), false);
  });
});

describe("offline mushaf navigation", () => {
  it("keeps the local ayah counts for every surah", () => {
    assert.equal(getSurahAyahCount(1), 7);
    assert.equal(getSurahAyahCount(2), 286);
    assert.equal(getSurahAyahCount(114), 6);
    assert.equal(isValidAyahRef(1, 7), true);
    assert.equal(isValidAyahRef(1, 8), false);
  });

  it("moves to the next and previous ayah without a network lookup", () => {
    assert.deepEqual(getAdjacentAyahRef(1, 7, "next"), {
      surahNumber: 2,
      ayahNumber: 1,
    });
    assert.deepEqual(getAdjacentAyahRef(2, 1, "previous"), {
      surahNumber: 1,
      ayahNumber: 7,
    });
    assert.equal(getAdjacentAyahRef(114, 6, "next"), null);
    assert.equal(getAdjacentAyahRef(1, 1, "previous"), null);
  });
});

describe("download management inventory", () => {
  it("parses reciter-specific cache URLs", () => {
    assert.deepEqual(
      parseAudioCacheRequestUrl("https://quran-audio.local/7/1/2"),
      { reciterId: "7", surahNumber: 1, ayahNumber: 2 },
    );
    assert.equal(
      parseAudioCacheRequestUrl("https://example.com/7/1/2"),
      null,
    );
  });

  it("counts a surah as downloaded only when every ayah file is present", () => {
    const files = [1, 2, 3, 4, 5, 6, 7].map((ayahNumber) => ({
      reciterId: "6",
      surahNumber: 1,
      ayahNumber,
      byteLength: 1000,
      cacheUrl: `https://quran-audio.local/6/1/${ayahNumber}`,
    }));
    files.push({
      reciterId: "7",
      surahNumber: 1,
      ayahNumber: 1,
      byteLength: 2000,
      cacheUrl: "https://quran-audio.local/7/1/1",
    });
    const inventory = classifyAudioInventory(files);
    assert.equal(inventory.downloadedSurahCount, 1);
    assert.equal(inventory.downloadedSurahs[0]?.reciterId, "6");
    assert.equal(inventory.individualAyahCount, 1);
    assert.equal(inventory.individualAyahs[0]?.reciterId, "7");
    assert.equal(inventory.totalBytes, 9000);
    assert.equal(inventory.reciterCount, 2);
  });

  it("keeps the same surah separate for two reciters", () => {
    const files = [];
    for (const reciterId of ["6", "7"]) {
      for (let ayahNumber = 1; ayahNumber <= 7; ayahNumber += 1) {
        files.push({
          reciterId,
          surahNumber: 1,
          ayahNumber,
          byteLength: reciterId === "6" ? 100 : 200,
          cacheUrl: `https://quran-audio.local/${reciterId}/1/${ayahNumber}`,
        });
      }
    }
    const inventory = classifyAudioInventory(files);
    assert.equal(inventory.downloadedSurahCount, 2);
    assert.equal(inventory.individualAyahCount, 0);
    assert.equal(inventory.downloadedSurahs[0]?.byteLength, 700);
    assert.equal(inventory.downloadedSurahs[1]?.byteLength, 1400);
  });

  it("does not treat a partial surah as fully downloaded", () => {
    const inventory = classifyAudioInventory([
      {
        reciterId: "6",
        surahNumber: 1,
        ayahNumber: 1,
        byteLength: 42003,
        cacheUrl: "https://quran-audio.local/6/1/1",
      },
      {
        reciterId: "6",
        surahNumber: 1,
        ayahNumber: 2,
        byteLength: 50990,
        cacheUrl: "https://quran-audio.local/6/1/2",
      },
    ]);
    assert.equal(inventory.downloadedSurahCount, 0);
    assert.equal(inventory.partialSurahs.length, 1);
    assert.equal(inventory.individualAyahCount, 2);
    assert.equal(formatAudioBytes(42003), "41.0 KB");
  });
});
