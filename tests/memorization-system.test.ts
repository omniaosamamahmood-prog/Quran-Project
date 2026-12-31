import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { weeklyActivity, successRate } from "../lib/memorization/activity.ts";
import {
  ayahKey,
  goalProgress,
  uniqueAyahKeys,
} from "../lib/memorization/goal-progress.ts";
import {
  enqueueAssessment,
  markQueueResult,
  pendingAssessments,
} from "../lib/memorization/offline-queue.ts";
import {
  preservedReviewAfterReturnToLearning,
  UNIT_DELETE_POLICY,
} from "../lib/memorization/retention.ts";
import { scheduleNextReview } from "../lib/memorization/scheduler.ts";
import { classifyAyahStrength } from "../lib/memorization/strength.ts";
import { computeNextReviewAt } from "../types/review.ts";

function collectKeys(messages: unknown, prefix = ""): string[] {
  if (!messages || typeof messages !== "object") {
    return [];
  }
  return Object.entries(messages as Record<string, unknown>).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") {
      return collectKeys(value, path);
    }
    return [path];
  });
}

describe("goal progress", () => {
  it("counts each memorized ayah once across overlapping units", () => {
    const page = uniqueAyahKeys([
      { surahNumber: 78, ayahNumber: 1 },
      { surahNumber: 78, ayahNumber: 2 },
      { surahNumber: 78, ayahNumber: 3 },
    ]);
    const range = uniqueAyahKeys([
      { surahNumber: 78, ayahNumber: 2 },
      { surahNumber: 78, ayahNumber: 3 },
      { surahNumber: 78, ayahNumber: 4 },
    ]);
    const memorized = new Set([...page, ...range]);
    assert.equal(memorized.size, 4);

    const goal = [
      ayahKey(78, 1),
      ayahKey(78, 2),
      ayahKey(78, 3),
      ayahKey(78, 4),
      ayahKey(78, 5),
    ];
    assert.deepEqual(goalProgress(goal, memorized), {
      memorizedAyahs: 4,
      totalAyahs: 5,
      percent: 80,
    });
  });
});

describe("per-ayah strength", () => {
  it("keeps untracked ayahs separate from weak and strong ayahs", () => {
    assert.equal(classifyAyahStrength(null), "untracked");
    assert.equal(
      classifyAyahStrength({
        attempts: 0,
        successfulRecalls: 0,
        failedRecalls: 0,
        consecutiveFailures: 0,
        strength: 40,
        lastRating: null,
      }),
      "untracked",
    );
    assert.equal(
      classifyAyahStrength({
        attempts: 3,
        successfulRecalls: 1,
        failedRecalls: 2,
        consecutiveFailures: 2,
        strength: 30,
        lastRating: "difficult",
      }),
      "weak",
    );
    assert.equal(
      classifyAyahStrength({
        attempts: 4,
        successfulRecalls: 4,
        failedRecalls: 0,
        consecutiveFailures: 0,
        strength: 82,
        lastRating: "easy",
      }),
      "strong",
    );
  });
});

describe("scheduler", () => {
  const from = new Date("2026-12-28T12:00:00.000Z");

  it("shortens the interval after a failed recall and lengthens it after success", () => {
    const failed = scheduleNextReview(
      {
        rating: "difficult",
        previousIntervalDays: 7,
        consecutiveSuccesses: 2,
        consecutiveFailures: 0,
        strength: 70,
        daysSinceLastReview: 7,
      },
      from,
    );
    const easy = scheduleNextReview(
      {
        rating: "easy",
        previousIntervalDays: 7,
        consecutiveSuccesses: 2,
        consecutiveFailures: 0,
        strength: 70,
        daysSinceLastReview: 7,
      },
      from,
    );
    assert.ok(failed.intervalDays < 7);
    assert.ok(easy.intervalDays > 7);
    assert.ok(failed.strength < 70);
    assert.ok(easy.strength > 70);
  });

  it("does not delay a difficult ayah to balance the day", () => {
    const dueCountsByDay = Array.from({ length: 10 }, () => 20);
    const result = scheduleNextReview(
      {
        rating: "difficult",
        previousIntervalDays: 3,
        consecutiveSuccesses: 0,
        consecutiveFailures: 1,
        strength: 40,
        daysSinceLastReview: 3,
        dueCountsByDay,
      },
      from,
    );
    assert.equal(result.intervalDays, 1);
  });

  it("spreads a strong review forward when the target day is already full", () => {
    const dueCountsByDay = Array.from({ length: 20 }, () => 0);
    dueCountsByDay[3] = 12;
    const result = scheduleNextReview(
      {
        rating: "good",
        previousIntervalDays: 0,
        consecutiveSuccesses: 0,
        consecutiveFailures: 0,
        strength: 40,
        daysSinceLastReview: null,
        dueCountsByDay,
      },
      from,
    );
    assert.equal(result.intervalDays, 4);
  });
});

describe("history and compatibility", () => {
  it("keeps the previous fixed interval helper readable", () => {
    const result = computeNextReviewAt("good", new Date("2026-12-28T00:00:00.000Z"));
    assert.equal(result.intervalDays, 3);
  });

  it("keeps a review schedule when a unit returns to learning", () => {
    const schedule = { nextReviewAt: "2026-12-30T00:00:00.000Z", lastRating: "good" };
    assert.deepEqual(preservedReviewAfterReturnToLearning(schedule), schedule);
  });

  it("documents that deleting a unit keeps history and ayah performance", () => {
    assert.equal(UNIT_DELETE_POLICY.keepsReviewHistory, true);
    assert.equal(UNIT_DELETE_POLICY.keepsAyahPerformance, true);
    assert.equal(UNIT_DELETE_POLICY.deletesActiveUnitSchedule, true);
  });

  it("records weekly activity without inventing missing days", () => {
    const days = weeklyActivity(
      ["2026-12-28T10:00:00.000Z", "2026-12-28T11:00:00.000Z"],
      new Date("2026-12-28T12:00:00.000Z"),
    );
    assert.equal(days.length, 7);
    assert.equal(days[6]?.count, 2);
    assert.equal(days[0]?.count, 0);
    assert.equal(successRate(3, 4), 75);
  });
});

describe("offline queue", () => {
  it("ignores a duplicate client id and keeps pending items until sync", () => {
    const first = enqueueAssessment([], {
      clientId: "abc",
      memorizationId: 1,
      sessionId: null,
      surahNumber: 1,
      ayahNumber: 1,
      rating: "good",
      queuedAt: "2026-12-28T00:00:00.000Z",
      status: "pending",
    });
    const duplicate = enqueueAssessment(first, first[0]!);
    assert.equal(duplicate.length, 1);
    assert.equal(pendingAssessments(duplicate).length, 1);
    const synced = markQueueResult(duplicate, "abc", "synced");
    assert.equal(pendingAssessments(synced).length, 0);
    const conflicted = markQueueResult(duplicate, "abc", "conflict", "newer_server_assessment");
    assert.equal(conflicted[0]?.status, "conflict");
  });
});

describe("migration security", () => {
  const sql = readFileSync("supabase/migrations/20261228_memorization_system.sql", "utf8");

  it("enables RLS and isolates every new table to the signed-in user", () => {
    for (const table of [
      "memorization_goals",
      "ayah_performance",
      "memorization_sessions",
      "review_history",
    ]) {
      assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
      assert.match(sql, new RegExp(`on public\\.${table} for select to authenticated`));
      assert.match(sql, /auth\.uid\(\) = user_id/);
    }
    assert.doesNotMatch(sql, /service_role/);
    assert.doesNotMatch(sql, /drop table/i);
  });

  it("keeps history when a memorization unit is deleted", () => {
    assert.match(sql, /memorization_id bigint references public\.memorization \(id\) on delete set null/);
  });
});

describe("localization", () => {
  it("keeps Arabic and English memorization and review keys aligned", () => {
    const en = JSON.parse(readFileSync("messages/en.json", "utf8"));
    const ar = JSON.parse(readFileSync("messages/ar.json", "utf8"));
    for (const namespace of ["Memorization", "Review"]) {
      assert.deepEqual(
        collectKeys(en[namespace]).sort(),
        collectKeys(ar[namespace]).sort(),
      );
    }
    assert.equal(en.Memorization.session.reveal, "Reveal ayah");
    assert.equal(ar.Memorization.session.reveal, "إظهار الآية");
  });
});
