import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adhkarPeriodFromHour } from "../lib/adhkar-time.ts";
import { dailyAyahIndex } from "../lib/daily-ayah.ts";
import { parseListenProgress } from "../lib/listen-progress.ts";
import { surahMatchesQuery } from "../lib/surah-search.ts";

describe("listen progress", () => {
  it("accepts a valid last-played ayah and reciter", () => {
    const progress = parseListenProgress({
      surahNumber: 1,
      ayahNumber: 3,
      reciterId: "7",
      updatedAt: "2026-12-31T10:00:00.000Z",
    });

    assert.deepEqual(progress, {
      surahNumber: 1,
      ayahNumber: 3,
      reciterId: "7",
      updatedAt: "2026-12-31T10:00:00.000Z",
    });
  });

  it("rejects unknown reciters and invalid ayahs", () => {
    assert.equal(
      parseListenProgress({
        surahNumber: 1,
        ayahNumber: 3,
        reciterId: "99",
        updatedAt: "2026-12-31T10:00:00.000Z",
      }),
      null,
    );
    assert.equal(
      parseListenProgress({
        surahNumber: 1,
        ayahNumber: 99,
        reciterId: "7",
        updatedAt: "2026-12-31T10:00:00.000Z",
      }),
      null,
    );
  });
});

describe("time-aware adhkar", () => {
  it("shows morning Adhkar from 04:00 through 14:59", () => {
    assert.equal(adhkarPeriodFromHour(4), "morning");
    assert.equal(adhkarPeriodFromHour(10), "morning");
    assert.equal(adhkarPeriodFromHour(14), "morning");
  });

  it("shows evening Adhkar from 15:00 through 03:59", () => {
    assert.equal(adhkarPeriodFromHour(15), "evening");
    assert.equal(adhkarPeriodFromHour(21), "evening");
    assert.equal(adhkarPeriodFromHour(3), "evening");
  });
});

describe("daily ayah", () => {
  it("returns the same index for the same UTC day", () => {
    const morning = new Date("2026-12-31T01:00:00.000Z");
    const evening = new Date("2026-12-31T22:00:00.000Z");
    assert.equal(dailyAyahIndex(6236, morning), dailyAyahIndex(6236, evening));
  });

  it("moves to another index on the next UTC day", () => {
    const today = dailyAyahIndex(6236, new Date("2026-12-31T12:00:00.000Z"));
    const tomorrow = dailyAyahIndex(6236, new Date("2027-01-01T12:00:00.000Z"));
    assert.notEqual(today, tomorrow);
    assert.ok(today >= 0 && today < 6236);
  });
});

describe("surah search", () => {
  it("matches Arabic names, numbers, and Arabic-Indic digits", () => {
    const fatiha = { number: 1, name: "الفاتحة" };
    assert.equal(surahMatchesQuery(fatiha, "فاتحة"), true);
    assert.equal(surahMatchesQuery(fatiha, "1"), true);
    assert.equal(surahMatchesQuery(fatiha, "١"), true);
    assert.equal(surahMatchesQuery(fatiha, "بقرة"), false);
  });
});
