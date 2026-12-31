import type { ReviewRating } from "../../types/review";

/** Configurable limits for the deterministic scheduler. */
export const SCHEDULER_LIMITS = {
  minIntervalDays: 1,
  maxIntervalDays: 60,
  dailyReviewCap: 12,
  maxSpreadDays: 3,
  difficultFactor: 0.4,
  goodFactor: 1.6,
  easyFactor: 2.2,
  firstGoodDays: 3,
  firstEasyDays: 7,
} as const;

export type ScheduleInput = {
  rating: ReviewRating;
  previousIntervalDays: number;
  consecutiveSuccesses: number;
  consecutiveFailures: number;
  strength: number;
  daysSinceLastReview: number | null;
  /** How many reviews are already due on each upcoming UTC day, index 0 = today. */
  dueCountsByDay?: number[];
};

export type ScheduleResult = {
  intervalDays: number;
  nextReviewAt: string;
  strength: number;
  consecutiveSuccesses: number;
  consecutiveFailures: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function startOfUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

/**
 * Adaptive interval from the latest rating and the ayah's own history.
 * Weak recalls return quickly. Repeated success lengthens the gap.
 * A difficult rating is never pushed later just to balance the day.
 */
export function scheduleNextReview(
  input: ScheduleInput,
  from: Date = new Date(),
): ScheduleResult {
  const previous = Math.max(0, input.previousIntervalDays);
  let intervalDays: number;
  let strength = input.strength;
  let consecutiveSuccesses = input.consecutiveSuccesses;
  let consecutiveFailures = input.consecutiveFailures;

  if (input.rating === "difficult") {
    consecutiveFailures += 1;
    consecutiveSuccesses = 0;
    strength = clamp(strength - 18 - Math.min(12, consecutiveFailures * 2), 0, 100);
    const base = previous <= 0 ? 1 : Math.floor(previous * SCHEDULER_LIMITS.difficultFactor);
    intervalDays = clamp(base, SCHEDULER_LIMITS.minIntervalDays, 3);
  } else if (input.rating === "good") {
    consecutiveSuccesses += 1;
    consecutiveFailures = 0;
    strength = clamp(strength + 8, 0, 100);
    intervalDays =
      previous <= 0
        ? SCHEDULER_LIMITS.firstGoodDays
        : Math.round(previous * SCHEDULER_LIMITS.goodFactor);
  } else {
    consecutiveSuccesses += 1;
    consecutiveFailures = 0;
    strength = clamp(strength + 14, 0, 100);
    intervalDays =
      previous <= 0
        ? SCHEDULER_LIMITS.firstEasyDays
        : Math.round(previous * SCHEDULER_LIMITS.easyFactor);
  }

  if (
    input.daysSinceLastReview != null &&
    input.daysSinceLastReview > Math.max(previous, 1) * 2 &&
    input.rating !== "easy"
  ) {
    intervalDays = Math.max(SCHEDULER_LIMITS.minIntervalDays, intervalDays - 1);
  }

  intervalDays = clamp(
    intervalDays,
    SCHEDULER_LIMITS.minIntervalDays,
    SCHEDULER_LIMITS.maxIntervalDays,
  );

  if (input.rating !== "difficult" && input.dueCountsByDay) {
    let spread = 0;
    while (
      spread < SCHEDULER_LIMITS.maxSpreadDays &&
      (input.dueCountsByDay[intervalDays + spread] ?? 0) >=
        SCHEDULER_LIMITS.dailyReviewCap
    ) {
      spread += 1;
    }
    intervalDays = clamp(
      intervalDays + spread,
      SCHEDULER_LIMITS.minIntervalDays,
      SCHEDULER_LIMITS.maxIntervalDays,
    );
  }

  const next = new Date(from.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return {
    intervalDays,
    nextReviewAt: next.toISOString(),
    strength,
    consecutiveSuccesses,
    consecutiveFailures,
  };
}

export function utcDayOffset(from: Date, days: number) {
  const start = startOfUtcDay(from);
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
}
