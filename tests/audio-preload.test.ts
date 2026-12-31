import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  adjacentCacheKey,
  audioPayloadCacheKey,
  canStartBufferedAudio,
  preparedTrackMatches,
  sameAyah,
} from "../lib/audio-preload.ts";

describe("audio preload helpers", () => {
  it("keys cached audio by surah, ayah, and reciter", () => {
    assert.equal(audioPayloadCacheKey(1, 2, "7"), "1:2:7");
    assert.notEqual(audioPayloadCacheKey(1, 2, "7"), audioPayloadCacheKey(1, 2, "2"));
  });

  it("keys adjacent lookups by direction", () => {
    assert.equal(adjacentCacheKey(1, 7, "next"), "1:7:next");
    assert.notEqual(adjacentCacheKey(1, 7, "next"), adjacentCacheKey(1, 7, "previous"));
  });

  it("matches a prepared next ayah only for the same reciter", () => {
    const prepared = { surahNumber: 2, ayahNumber: 1, reciterId: "7" };
    assert.equal(
      preparedTrackMatches(prepared, {
        surahNumber: 2,
        ayahNumber: 1,
        reciterId: "7",
      }),
      true,
    );
    assert.equal(
      preparedTrackMatches(prepared, {
        surahNumber: 2,
        ayahNumber: 1,
        reciterId: "2",
      }),
      false,
    );
  });

  it("treats only buffered audio as ready to start immediately", () => {
    assert.equal(canStartBufferedAudio(2), false);
    assert.equal(canStartBufferedAudio(3), true);
    assert.equal(canStartBufferedAudio(4), true);
  });

  it("compares ayah identity without depending on reciter", () => {
    assert.equal(
      sameAyah({ surahNumber: 1, ayahNumber: 7 }, { surahNumber: 1, ayahNumber: 7 }),
      true,
    );
    assert.equal(
      sameAyah({ surahNumber: 1, ayahNumber: 7 }, { surahNumber: 2, ayahNumber: 1 }),
      false,
    );
  });
});
