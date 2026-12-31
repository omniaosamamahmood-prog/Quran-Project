import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeAudioUrl } from "../lib/audio-url.ts";

describe("audio URL normalization", () => {
  it("keeps a normal verses CDN path on verses.quran.com", () => {
    assert.equal(
      normalizeAudioUrl("Alafasy/mp3/001001.mp3"),
      "https://verses.quran.com/Alafasy/mp3/001001.mp3",
    );
  });

  it("does not prefix the verses CDN onto a path that already names another host", () => {
    assert.equal(
      normalizeAudioUrl(
        "mirrors.quranicaudio.com/everyayah/Husary_64kbps/001001.mp3",
      ),
      "https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/001001.mp3",
    );
  });

  it("rewrites a verses CDN URL that was prefixed onto another host", () => {
    assert.equal(
      normalizeAudioUrl(
        "https://verses.quran.com/mirrors.quranicaudio.com/everyayah/Husary_64kbps/001001.mp3",
      ),
      "https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/001001.mp3",
    );
  });

  it("leaves an already correct absolute URL unchanged", () => {
    assert.equal(
      normalizeAudioUrl("https://verses.quran.com/Husary/mp3/001001.mp3"),
      "https://verses.quran.com/Husary/mp3/001001.mp3",
    );
  });
});
