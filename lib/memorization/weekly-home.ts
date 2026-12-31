import { weeklyActivity } from "@/lib/memorization/activity";
import { keysCoveredByUnits } from "@/lib/memorization/coverage";
import {
  buildGoalProgress,
  loadGoals,
  loadReviewHistoryResult,
  type GoalProgressView,
} from "@/lib/memorization/dashboard";
import { loadMemorizationRows } from "@/lib/memorization";

export type WeeklyHomeActivity = {
  reviewsCompleted: number;
  ayahsPracticed: number;
  goal: GoalProgressView | null;
};

function startOfWeeklyWindow(now: Date) {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6),
  ).toISOString();
}

export async function loadWeeklyHomeActivity(
  now: Date = new Date(),
): Promise<{ ok: true; activity: WeeklyHomeActivity } | { ok: false }> {
  const [historyResult, goalsResult, rowsResult] = await Promise.all([
    loadReviewHistoryResult({ since: startOfWeeklyWindow(now) }),
    loadGoals(),
    loadMemorizationRows(),
  ]);

  if (!historyResult.ok || !goalsResult.ok || !rowsResult.ok) {
    return { ok: false };
  }

  const assessments = historyResult.rows.filter(
    (row) => row.source === "assessment",
  );
  const practiced = new Set(
    assessments.map((row) => `${row.surah_number}:${row.ayah_number}`),
  );
  const memorizedKeys = keysCoveredByUnits(rowsResult.rows, "memorized");
  const activeGoal =
    buildGoalProgress(goalsResult.goals, memorizedKeys).find(
      (item) => item.goal.status === "active",
    ) ?? null;

  return {
    ok: true,
    activity: {
      reviewsCompleted: weeklyActivity(
        assessments.map((row) => row.assessed_at),
        now,
      ).reduce((sum, day) => sum + day.count, 0),
      ayahsPracticed: practiced.size,
      goal: activeGoal,
    },
  };
}
