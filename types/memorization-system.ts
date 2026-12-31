import type { ReviewRating } from "@/types/review";

export type GoalStatus = "active" | "paused" | "completed";

export type MemorizationGoalRow = {
  id: number;
  user_id: string;
  title: string;
  start_surah: number;
  start_ayah: number;
  end_surah: number;
  end_ayah: number;
  target_date: string | null;
  status: GoalStatus;
  created_at: string;
  updated_at: string;
};

export type AyahPerformanceRow = {
  id: number;
  user_id: string;
  surah_number: number;
  ayah_number: number;
  attempts: number;
  successful_recalls: number;
  failed_recalls: number;
  consecutive_successes: number;
  consecutive_failures: number;
  strength: number;
  last_rating: ReviewRating | null;
  last_assessed_at: string | null;
  next_review_at: string | null;
  interval_days: number;
  created_at: string;
  updated_at: string;
};

export type SessionMode = "practice" | "review";
export type SessionStatus = "active" | "completed" | "abandoned";

export type MemorizationSessionRow = {
  id: string;
  user_id: string;
  memorization_id: number | null;
  mode: SessionMode;
  ayah_keys: string[];
  current_index: number;
  status: SessionStatus;
  created_at: string;
  updated_at: string;
};

export type ReviewHistoryRow = {
  id: number;
  user_id: string;
  memorization_id: number | null;
  session_id: string | null;
  client_id: string | null;
  surah_number: number;
  ayah_number: number;
  rating: ReviewRating;
  previous_interval_days: number;
  new_interval_days: number;
  assessed_at: string;
  source: "assessment" | "legacy";
};

export const GOAL_ROW_COLUMNS =
  "id, user_id, title, start_surah, start_ayah, end_surah, end_ayah, target_date, status, created_at, updated_at";

export const AYAH_PERFORMANCE_COLUMNS =
  "id, user_id, surah_number, ayah_number, attempts, successful_recalls, failed_recalls, consecutive_successes, consecutive_failures, strength, last_rating, last_assessed_at, next_review_at, interval_days, created_at, updated_at";

export const SESSION_ROW_COLUMNS =
  "id, user_id, memorization_id, mode, ayah_keys, current_index, status, created_at, updated_at";

export const HISTORY_ROW_COLUMNS =
  "id, user_id, memorization_id, session_id, client_id, surah_number, ayah_number, rating, previous_interval_days, new_interval_days, assessed_at, source";

export function isGoalStatus(value: string): value is GoalStatus {
  return value === "active" || value === "paused" || value === "completed";
}

export function isSessionMode(value: string): value is SessionMode {
  return value === "practice" || value === "review";
}
