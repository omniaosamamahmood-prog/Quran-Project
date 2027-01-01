import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { buildMediaSessionMetadata } from "../lib/audio-media-session.ts";

const track = {
  surahName: "الفاتحة",
  ayahNumber: 2,
  verseKey: "1:2",
  reciterNameAr: "مشاري راشد العفاسي",
  reciterNameEn: "Mishari Rashid al-Afasy",
};

describe("lock-screen media metadata", () => {
  it("uses Arabic surah, ayah, and reciter labels in Arabic", () => {
    assert.deepEqual(buildMediaSessionMetadata(track, "ar"), {
      title: "الفاتحة · الآية 2",
      artist: "مشاري راشد العفاسي",
      album: "رفيق القرآن",
    });
  });

  it("keeps the Arabic surah name and English reciter labels in English", () => {
    assert.deepEqual(buildMediaSessionMetadata(track, "en"), {
      title: "الفاتحة · Ayah 2",
      artist: "Mishari Rashid al-Afasy",
      album: "Quran Companion",
    });
  });

  it("falls back to the verse key when the surah name is missing", () => {
    const metadata = buildMediaSessionMetadata(
      { ...track, surahName: "  " },
      "en",
    );
    assert.equal(metadata.title, "1:2 · Ayah 2");
  });
});

describe("background playback wiring", () => {
  const provider = readFileSync(
    new URL("../components/audio/AudioProvider.tsx", import.meta.url),
    "utf8",
  );

  it("keeps persistent audio elements in the document and registers Media Session controls", () => {
    assert.equal(provider.includes("attachPlaybackElement"), true);
    assert.equal(provider.includes("bindMediaSessionHandlers"), true);
    assert.equal(provider.includes("updateMediaSessionMetadata"), true);
    assert.equal(provider.includes("unlockPlaybackElement"), true);
    assert.equal(provider.includes("setPlaybackAudioSession"), true);
  });

  it("does not pause recitation when the page becomes hidden", () => {
    assert.equal(provider.includes("visibilitychange"), true);
    assert.equal(provider.includes('document.visibilityState === "visible"'), true);
    assert.equal(/visibilityState === ["']hidden["'][\s\S]{0,80}pause\(/.test(provider), false);
    assert.equal(provider.includes("cacheAyahAudio"), false);
  });

  it("continues the next ayah on the already playing element while the page is hidden", () => {
    assert.equal(provider.includes("isDocumentHidden()"), true);
    assert.equal(provider.includes("playOnActiveElement(outgoing)"), true);
  });
});
