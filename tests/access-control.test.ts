import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

function read(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

describe("guest and login access", () => {
  it("keeps public Quran, listen, and adhkar pages free of login gates", () => {
    for (const path of [
      "app/[locale]/page.tsx",
      "app/[locale]/quran/page.tsx",
      "app/[locale]/quran/[surahNumber]/page.tsx",
      "app/[locale]/quran/page/[pageNumber]/page.tsx",
      "app/[locale]/listen/page.tsx",
      "app/[locale]/listen/downloads/page.tsx",
      "app/[locale]/adhkar/page.tsx",
      "app/[locale]/adhkar/[slug]/page.tsx",
    ]) {
      const source = read(path);
      assert.equal(source.includes("LoginRequired"), false, path);
      assert.equal(source.includes("requireUser"), false, path);
    }
  });

  it("shows an in-app login gate on personal pages instead of a silent redirect", () => {
    for (const path of [
      "app/[locale]/favorites/page.tsx",
      "app/[locale]/memorization/page.tsx",
      "app/[locale]/memorization/practice/[memorizationId]/page.tsx",
      "app/[locale]/review/page.tsx",
      "app/[locale]/review/session/page.tsx",
    ]) {
      const source = read(path);
      assert.equal(source.includes("getOptionalUser"), true, path);
      assert.equal(source.includes("LoginRequired"), true, path);
      assert.equal(source.includes("requireUser"), false, path);
    }
  });

  it("routes personal writes through server actions instead of the browser client", () => {
    for (const path of [
      "components/favorites/FavoriteToggle.tsx",
      "components/memorization/MemorizeUnitButton.tsx",
      "components/reading-progress/SaveReadingPosition.tsx",
    ]) {
      const source = read(path);
      assert.equal(source.includes("@/lib/supabase/client"), false, path);
      assert.equal(source.includes("LoginPrompt"), true, path);
    }

    assert.equal(
      read("components/favorites/FavoriteToggle.tsx").includes("toggleFavorite"),
      true,
    );
    assert.equal(
      read("components/reading-progress/SaveReadingPosition.tsx").includes(
        "saveReadingProgress",
      ),
      true,
    );
  });

  it("requires a signed-in user before personal server writes", () => {
    for (const path of [
      "app/actions/favorites.ts",
      "app/actions/reading-progress.ts",
      "app/actions/memorization.ts",
      "app/actions/review.ts",
      "app/actions/goals.ts",
      "app/actions/sessions.ts",
    ]) {
      const source = read(path);
      assert.equal(source.includes("auth.getUser()"), true, path);
      assert.equal(source.includes("auth_required"), true, path);
    }
  });

  it("preserves a safe return path after login", () => {
    const login = read("app/[locale]/login/page.tsx");
    const google = read("components/auth/GoogleSignInButton.tsx");
    const confirm = read("app/auth/confirm/route.ts");
    const callback = read("app/auth/callback/route.ts");

    assert.equal(login.includes("getSafeInternalPath"), true);
    assert.equal(google.includes("getSafeInternalPath"), true);
    assert.equal(confirm.includes("getSafeInternalPath"), true);
    assert.equal(callback.includes("getSafeInternalPath"), true);
  });
});
