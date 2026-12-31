import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function read(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

describe("Mushaf listen without tapping an ayah", () => {
  it("starts surah playback from the page listen control", () => {
    const reader = read("components/quran/MushafPageReader.tsx");
    const download = read("components/quran/MushafSurahDownload.tsx");

    assert.equal(reader.includes("startAyahNumber: segment.ayahs[0]?.ayahNumber ?? 1"), true);
    assert.equal(download.includes("MushafSurahListenButton"), true);
    assert.equal(download.includes("playAyah({"), true);
    assert.equal(download.includes("ayahNumber: startAyahNumber"), true);
    assert.equal(download.includes("autoplay: true"), true);
    assert.equal(download.includes('t("listenSurah"'), true);
  });

  it("keeps Arabic and English copy for the Mushaf listen action", () => {
    const ar = JSON.parse(read("messages/ar.json")) as {
      Quran: { pageReader: { listenLabel: string; listenSurah: string } };
    };
    const en = JSON.parse(read("messages/en.json")) as {
      Quran: { pageReader: { listenLabel: string; listenSurah: string } };
    };

    assert.equal(ar.Quran.pageReader.listenSurah, "استمع {name}");
    assert.equal(en.Quran.pageReader.listenSurah, "Listen to {name}");
    assert.equal(ar.Quran.pageReader.listenLabel, "الاستماع والقراءة");
    assert.equal(en.Quran.pageReader.listenLabel, "Listening and reading");
  });
});
