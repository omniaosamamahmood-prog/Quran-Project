import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  consumeRepeatPlay,
  createRepeatSession,
  isMemorizationRepeatCount,
  repeatOnEnded,
} from "../lib/audio-repeat.ts";

describe("memorization ayah repeat", () => {
  it("accepts the practice counts 1, 3, 5, and 10", () => {
    assert.equal(isMemorizationRepeatCount(1), true);
    assert.equal(isMemorizationRepeatCount(3), true);
    assert.equal(isMemorizationRepeatCount(5), true);
    assert.equal(isMemorizationRepeatCount(10), true);
    assert.equal(isMemorizationRepeatCount(6), false);
  });

  it("replays while plays remain, then stops", () => {
    const session = createRepeatSession(7, 3, 3);
    assert.ok(session);
    assert.equal(repeatOnEnded(session, { surahNumber: 7, ayahNumber: 3 }), "replay");

    const second = consumeRepeatPlay(session);
    assert.equal(second.remaining, 2);
    assert.equal(repeatOnEnded(second, { surahNumber: 7, ayahNumber: 3 }), "replay");

    const last = consumeRepeatPlay(second);
    assert.equal(last.remaining, 1);
    assert.equal(repeatOnEnded(last, { surahNumber: 7, ayahNumber: 3 }), "stop");
  });

  it("does not treat a different ayah as part of the repeat session", () => {
    const session = createRepeatSession(7, 6, 10);
    assert.equal(
      repeatOnEnded(session, { surahNumber: 7, ayahNumber: 10 }),
      "passthrough",
    );
  });
});
