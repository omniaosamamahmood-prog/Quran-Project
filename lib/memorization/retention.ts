/**
 * Deleting a memorization unit removes the unit and its active unit schedule
 * (the existing foreign key cascades `memorization_reviews`).
 * Review history stays, with `memorization_id` set to null.
 * Per-ayah performance stays, because it belongs to the ayah, not the unit.
 * Returning a unit to Learning keeps the review row, its dates, and all history.
 */
export const UNIT_DELETE_POLICY = {
  deletesUnit: true,
  deletesActiveUnitSchedule: true,
  keepsReviewHistory: true,
  keepsAyahPerformance: true,
} as const;

export function preservedReviewAfterReturnToLearning<T>(schedule: T): T {
  return schedule;
}
