import { createClient } from "@/lib/supabase/server";
import { weeklyActivity, successRate, type DayCount } from "@/lib/memorization/activity";
import { ayahsInSpan, keysCoveredByUnits } from "@/lib/memorization/coverage";
import { ayahKey, goalProgress } from "@/lib/memorization/goal-progress";
import { isMissingSchemaError } from "@/lib/memorization/schema";
import { classifyAyahStrength } from "@/lib/memorization/strength";
import { loadMemorizationRows } from "@/lib/memorization";
import { getReviewDashboardCounts } from "@/lib/review";
import {
  AYAH_PERFORMANCE_COLUMNS,
  GOAL_ROW_COLUMNS,
  HISTORY_ROW_COLUMNS,
  type AyahPerformanceRow,
  type MemorizationGoalRow,
  type ReviewHistoryRow,
} from "@/types/memorization-system";
import type { MemorizationRow } from "@/types/memorization";

export type GoalProgressView = {
  goal: MemorizationGoalRow;
  memorizedAyahs: number;
  totalAyahs: number;
  percent: number;
};

export type WeakAyahView = {
  surahNumber: number;
  ayahNumber: number;
  strength: number;
  lastRating: string | null;
};

export type MemorizationDashboard = {
  schemaReady: boolean;
  memorizedAyahs: number;
  learningAyahs: number;
  goalPercent: number;
  dueToday: number;
  overdue: number;
  weakAyahs: WeakAyahView[];
  strongAyahs: number;
  weeklyMemorization: DayCount[];
  weeklyReviews: DayCount[];
  recentSuccessRate: number | null;
  goals: GoalProgressView[];
  history: ReviewHistoryRow[];
};

function emptyDashboard(schemaReady: boolean): MemorizationDashboard {
  return {
    schemaReady,
    memorizedAyahs: 0,
    learningAyahs: 0,
    goalPercent: 0,
    dueToday: 0,
    overdue: 0,
    weakAyahs: [],
    strongAyahs: 0,
    weeklyMemorization: weeklyActivity([]),
    weeklyReviews: weeklyActivity([]),
    recentSuccessRate: null,
    goals: [],
    history: [],
  };
}

function startOfUtcDay(date: Date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export async function loadGoals(): Promise<
  | { ok: true; schemaReady: true; goals: MemorizationGoalRow[] }
  | { ok: true; schemaReady: false; goals: [] }
  | { ok: false }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: true, schemaReady: true, goals: [] };
  }

  const { data, error } = await supabase
    .from("memorization_goals")
    .select(GOAL_ROW_COLUMNS)
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) {
      return { ok: true, schemaReady: false, goals: [] };
    }
    return { ok: false };
  }

  return { ok: true, schemaReady: true, goals: (data ?? []) as MemorizationGoalRow[] };
}

export async function loadAyahPerformance(): Promise<
  | { ok: true; schemaReady: boolean; rows: AyahPerformanceRow[] }
  | { ok: false }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: true, schemaReady: true, rows: [] };
  }

  const { data, error } = await supabase
    .from("ayah_performance")
    .select(AYAH_PERFORMANCE_COLUMNS)
    .eq("user_id", user.id);

  if (error) {
    if (isMissingSchemaError(error)) {
      return { ok: true, schemaReady: false, rows: [] };
    }
    return { ok: false };
  }

  return {
    ok: true,
    schemaReady: true,
    rows: (data ?? []) as AyahPerformanceRow[],
  };
}

export async function loadReviewHistory(limit = 20): Promise<ReviewHistoryRow[]> {
  const result = await loadReviewHistoryResult({ limit });
  return result.ok ? result.rows : [];
}

export async function loadReviewHistoryResult(options?: {
  limit?: number;
  since?: string;
}): Promise<{ ok: true; rows: ReviewHistoryRow[] } | { ok: false }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: true, rows: [] };
  }

  let query = supabase
    .from("review_history")
    .select(HISTORY_ROW_COLUMNS)
    .eq("user_id", user.id)
    .order("assessed_at", { ascending: false });

  if (options?.since) {
    query = query.gte("assessed_at", options.since);
  }
  if (options?.limit) {
    query = query.limit(options.limit);
  }

  const { data, error } = await query;

  if (error || !data) {
    return { ok: false };
  }
  return { ok: true, rows: data as ReviewHistoryRow[] };
}

export function buildGoalProgress(
  goals: MemorizationGoalRow[],
  memorizedKeys: Set<string>,
): GoalProgressView[] {
  return goals.map((goal) => {
    const span = ayahsInSpan(
      { surahNumber: goal.start_surah, ayahNumber: goal.start_ayah },
      { surahNumber: goal.end_surah, ayahNumber: goal.end_ayah },
    );
    const progress = goalProgress(
      span.map((ayah) => ayahKey(ayah.surahNumber, ayah.ayahNumber)),
      memorizedKeys,
    );
    return { goal, ...progress };
  });
}

export async function loadMemorizationDashboard(
  now: Date = new Date(),
): Promise<MemorizationDashboard> {
  const rowsResult = await loadMemorizationRows();
  const rows: MemorizationRow[] = rowsResult.ok ? rowsResult.rows : [];
  const memorizedKeys = keysCoveredByUnits(rows, "memorized");
  const learningKeys = keysCoveredByUnits(rows, "learning");

  const [goalsResult, performanceResult, history] = await Promise.all([
    loadGoals(),
    loadAyahPerformance(),
    loadReviewHistory(40),
  ]);

  if (!goalsResult.ok || !performanceResult.ok) {
    const fallback = emptyDashboard(false);
    fallback.memorizedAyahs = memorizedKeys.size;
    fallback.learningAyahs = [...learningKeys].filter((key) => !memorizedKeys.has(key)).length;
    return fallback;
  }

  const schemaReady = goalsResult.schemaReady && performanceResult.schemaReady;
  const goals = buildGoalProgress(goalsResult.goals, memorizedKeys);
  const activeGoals = goals.filter((item) => item.goal.status === "active");
  const goalPercent =
    activeGoals.length === 0
      ? 0
      : Math.round(
          activeGoals.reduce((sum, item) => sum + item.percent, 0) / activeGoals.length,
        );

  const startToday = startOfUtcDay(now);
  const endToday = startToday + 24 * 60 * 60 * 1000;
  let dueToday = 0;
  let overdue = 0;
  const weakAyahs: WeakAyahView[] = [];
  let strongAyahs = 0;

  for (const row of performanceResult.rows) {
    const strength = classifyAyahStrength({
      attempts: row.attempts,
      successfulRecalls: row.successful_recalls,
      failedRecalls: row.failed_recalls,
      consecutiveFailures: row.consecutive_failures,
      strength: row.strength,
      lastRating: row.last_rating,
    });
    if (strength === "weak") {
      weakAyahs.push({
        surahNumber: row.surah_number,
        ayahNumber: row.ayah_number,
        strength: row.strength,
        lastRating: row.last_rating,
      });
    } else if (strength === "strong") {
      strongAyahs += 1;
    }

    if (!row.next_review_at) {
      continue;
    }
    const nextMs = new Date(row.next_review_at).getTime();
    if (nextMs < startToday) {
      overdue += 1;
    } else if (nextMs < endToday) {
      dueToday += 1;
    }
  }

  weakAyahs.sort((a, b) => a.strength - b.strength);

  const memorizedStamps = rows
    .filter((row) => row.memorized_at)
    .map((row) => row.memorized_at as string);
  const reviewStamps = history
    .filter((row) => row.source === "assessment")
    .map((row) => row.assessed_at);

  const recent = history.filter((row) => row.source === "assessment").slice(0, 20);
  const successes = recent.filter((row) => row.rating !== "difficult").length;
  const unitCounts = await getReviewDashboardCounts(now);

  return {
    schemaReady,
    memorizedAyahs: memorizedKeys.size,
    learningAyahs: [...learningKeys].filter((key) => !memorizedKeys.has(key)).length,
    goalPercent,
    dueToday: Math.max(dueToday, unitCounts.dueToday),
    overdue: Math.max(overdue, unitCounts.overdue),
    weakAyahs: weakAyahs.slice(0, 12),
    strongAyahs,
    weeklyMemorization: weeklyActivity(memorizedStamps, now),
    weeklyReviews: weeklyActivity(reviewStamps, now),
    recentSuccessRate: successRate(successes, recent.length),
    goals,
    history,
  };
}
