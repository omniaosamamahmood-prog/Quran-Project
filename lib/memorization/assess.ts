import { createClient } from "@/lib/supabase/server";
import { ayahsCoveredByUnit } from "@/lib/memorization/coverage";
import { ayahKey } from "@/lib/memorization/goal-progress";
import { isMissingSchemaError } from "@/lib/memorization/schema";
import { scheduleNextReview } from "@/lib/memorization/scheduler";
import {
  AYAH_PERFORMANCE_COLUMNS,
  type AyahPerformanceRow,
} from "@/types/memorization-system";
import { isReviewRating, type ReviewRating } from "@/types/review";

export type AssessmentInput = {
  memorizationId: number | null;
  sessionId: string | null;
  clientId: string;
  surahNumber: number;
  ayahNumber: number;
  rating: string;
  /** Client time the user rated. Used only to detect a newer server assessment. */
  queuedAt?: string;
};

export type AssessmentResult =
  | { ok: true; duplicate?: boolean; conflict?: boolean }
  | {
      ok: false;
      error:
        | "auth_required"
        | "invalid"
        | "not_found"
        | "failed"
        | "permission"
        | "schema"
        | "conflict";
      code?: string;
    };

function daysBetween(fromIso: string | null, now: Date) {
  if (!fromIso) {
    return null;
  }
  const delta = now.getTime() - new Date(fromIso).getTime();
  return Math.max(0, Math.floor(delta / (24 * 60 * 60 * 1000)));
}

async function dueCountsByDay(
  userId: string,
  now: Date,
): Promise<number[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ayah_performance")
    .select("next_review_at")
    .eq("user_id", userId)
    .not("next_review_at", "is", null);

  const counts = Array.from({ length: 64 }, () => 0);
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (const row of data ?? []) {
    const next = row.next_review_at as string | null;
    if (!next) continue;
    const day = Math.floor(
      (Date.UTC(
        new Date(next).getUTCFullYear(),
        new Date(next).getUTCMonth(),
        new Date(next).getUTCDate(),
      ) -
        start) /
        (24 * 60 * 60 * 1000),
    );
    if (day >= 0 && day < counts.length) {
      counts[day] += 1;
    }
  }
  return counts;
}

/**
 * Record one ayah assessment, update that ayah's schedule, and append history.
 * A repeated client id is treated as already saved.
 */
export async function recordAyahAssessment(
  input: AssessmentInput,
): Promise<AssessmentResult> {
  if (!isReviewRating(input.rating)) {
    return { ok: false, error: "invalid" };
  }
  if (
    !Number.isInteger(input.surahNumber) ||
    !Number.isInteger(input.ayahNumber) ||
    !input.clientId ||
    input.clientId.length > 80
  ) {
    return { ok: false, error: "invalid" };
  }

  const rating: ReviewRating = input.rating;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "auth_required" };
  }

  const { data: existingHistory, error: historyLookupError } = await supabase
    .from("review_history")
    .select("id")
    .eq("user_id", user.id)
    .eq("client_id", input.clientId)
    .maybeSingle();

  if (historyLookupError) {
    if (isMissingSchemaError(historyLookupError)) {
      return { ok: false, error: "schema", code: historyLookupError.code };
    }
    return { ok: false, error: "failed", code: historyLookupError.code };
  }
  if (existingHistory) {
    return { ok: true, duplicate: true };
  }

  const { data: performance, error: performanceError } = await supabase
    .from("ayah_performance")
    .select(AYAH_PERFORMANCE_COLUMNS)
    .eq("user_id", user.id)
    .eq("surah_number", input.surahNumber)
    .eq("ayah_number", input.ayahNumber)
    .maybeSingle();

  if (performanceError) {
    if (isMissingSchemaError(performanceError)) {
      return { ok: false, error: "schema", code: performanceError.code };
    }
    return { ok: false, error: "failed", code: performanceError.code };
  }

  const current = performance as AyahPerformanceRow | null;
  if (
    input.queuedAt &&
    current?.last_assessed_at &&
    new Date(current.last_assessed_at).getTime() > new Date(input.queuedAt).getTime()
  ) {
    return { ok: false, error: "conflict" };
  }

  const now = new Date();
  const scheduled = scheduleNextReview(
    {
      rating,
      previousIntervalDays: current?.interval_days ?? 0,
      consecutiveSuccesses: current?.consecutive_successes ?? 0,
      consecutiveFailures: current?.consecutive_failures ?? 0,
      strength: current?.strength ?? 40,
      daysSinceLastReview: daysBetween(current?.last_assessed_at ?? null, now),
      dueCountsByDay: await dueCountsByDay(user.id, now),
    },
    now,
  );

  const nextRow = {
    user_id: user.id,
    surah_number: input.surahNumber,
    ayah_number: input.ayahNumber,
    attempts: (current?.attempts ?? 0) + 1,
    successful_recalls:
      (current?.successful_recalls ?? 0) + (rating === "difficult" ? 0 : 1),
    failed_recalls: (current?.failed_recalls ?? 0) + (rating === "difficult" ? 1 : 0),
    consecutive_successes: scheduled.consecutiveSuccesses,
    consecutive_failures: scheduled.consecutiveFailures,
    strength: scheduled.strength,
    last_rating: rating,
    last_assessed_at: now.toISOString(),
    next_review_at: scheduled.nextReviewAt,
    interval_days: scheduled.intervalDays,
    updated_at: now.toISOString(),
  };

  const { error: upsertError } = await supabase
    .from("ayah_performance")
    .upsert(nextRow, { onConflict: "user_id,surah_number,ayah_number" });

  if (upsertError) {
    if (upsertError.code === "42501") {
      return { ok: false, error: "permission", code: upsertError.code };
    }
    return { ok: false, error: "failed", code: upsertError.code };
  }

  const { error: insertError } = await supabase.from("review_history").insert({
    user_id: user.id,
    memorization_id: input.memorizationId,
    session_id: input.sessionId,
    client_id: input.clientId,
    surah_number: input.surahNumber,
    ayah_number: input.ayahNumber,
    rating,
    previous_interval_days: current?.interval_days ?? 0,
    new_interval_days: scheduled.intervalDays,
    assessed_at: now.toISOString(),
    source: "assessment",
  });

  if (insertError) {
    if (insertError.code === "23505") {
      return { ok: true, duplicate: true };
    }
    return { ok: false, error: "failed", code: insertError.code };
  }

  if (input.memorizationId) {
    await refreshUnitSchedule(user.id, input.memorizationId, rating, now);
  }

  return { ok: true };
}

async function refreshUnitSchedule(
  userId: string,
  memorizationId: number,
  rating: ReviewRating,
  now: Date,
) {
  const supabase = await createClient();
  const { data: unit } = await supabase
    .from("memorization")
    .select(
      "id, unit_type, surah_number, start_ayah_number, end_ayah_number, page_number, status",
    )
    .eq("user_id", userId)
    .eq("id", memorizationId)
    .maybeSingle();

  if (!unit || unit.status !== "memorized") {
    return;
  }

  const ayahs = ayahsCoveredByUnit(unit);
  const keys = new Set(ayahs.map((ayah) => ayahKey(ayah.surahNumber, ayah.ayahNumber)));
  const { data: performance } = await supabase
    .from("ayah_performance")
    .select("surah_number, ayah_number, next_review_at, interval_days")
    .eq("user_id", userId);

  const relevant = (performance ?? []).filter((row) =>
    keys.has(ayahKey(row.surah_number as number, row.ayah_number as number)),
  );
  if (relevant.length === 0) {
    return;
  }

  const earliest = relevant.reduce((best, row) => {
    if (!row.next_review_at) return best;
    if (!best?.next_review_at) return row;
    return new Date(row.next_review_at as string).getTime() <
      new Date(best.next_review_at as string).getTime()
      ? row
      : best;
  }, relevant[0]);

  const { data: review } = await supabase
    .from("memorization_reviews")
    .select("id, review_count")
    .eq("user_id", userId)
    .eq("memorization_id", memorizationId)
    .maybeSingle();

  if (!review || !earliest?.next_review_at) {
    return;
  }

  await supabase
    .from("memorization_reviews")
    .update({
      last_reviewed_at: now.toISOString(),
      next_review_at: earliest.next_review_at,
      review_count: (Number(review.review_count) || 0) + 1,
      last_rating: rating,
      interval_days: earliest.interval_days ?? 0,
      updated_at: now.toISOString(),
    })
    .eq("user_id", userId)
    .eq("id", review.id);
}
