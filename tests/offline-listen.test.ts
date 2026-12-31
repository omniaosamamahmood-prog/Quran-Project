import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function read(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

describe("offline listen from downloads", () => {
  it("offers a downloads button when the device is offline", () => {
    const prompt = read("components/audio/OfflineDownloadsPrompt.tsx");
    const layout = read("app/[locale]/layout.tsx");
    const player = read("components/audio/GlobalAudioPlayer.tsx");
    const listenPage = read("app/[locale]/listen/page.tsx");
    const offlinePage = read("app/[locale]/offline/page.tsx");

    assert.equal(prompt.includes('href="/listen/downloads"'), true);
    assert.equal(layout.includes("OfflineDownloadsPrompt"), true);
    assert.equal(player.includes('href="/listen/downloads"'), true);
    assert.equal(listenPage.includes("OfflineDownloadsPrompt"), true);
    assert.equal(offlinePage.includes('href="/listen/downloads"'), true);
  });

  it("keeps Arabic and English copy for the offline downloads action", () => {
    const ar = JSON.parse(read("messages/ar.json")) as {
      Audio: { offlineListen: { action: string; banner: string } };
      Offline: { openDownloads: string };
    };
    const en = JSON.parse(read("messages/en.json")) as {
      Audio: { offlineListen: { action: string; banner: string } };
      Offline: { openDownloads: string };
    };

    assert.equal(ar.Audio.offlineListen.action, "افتح التنزيلات");
    assert.equal(en.Audio.offlineListen.action, "Open downloads");
    assert.match(ar.Audio.offlineListen.banner, /الإنترنت/);
    assert.match(en.Audio.offlineListen.banner, /internet/i);
    assert.equal(ar.Offline.openDownloads, "الاستماع من التنزيلات");
    assert.equal(en.Offline.openDownloads, "Listen from downloads");
  });
});
