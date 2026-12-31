export type AyahStrengthInput = {
  attempts: number;
  successfulRecalls: number;
  failedRecalls: number;
  consecutiveFailures: number;
  strength: number;
  lastRating: "difficult" | "good" | "easy" | null;
};

export type AyahStrength = "untracked" | "weak" | "steady" | "strong";

/**
 * Weak ayahs come from recorded performance only.
 * An ayah with no attempts stays untracked, even if its unit is marked memorized.
 */
export function classifyAyahStrength(input: AyahStrengthInput | null): AyahStrength {
  if (!input || input.attempts <= 0) {
    return "untracked";
  }

  if (
    input.lastRating === "difficult" ||
    input.strength < 45 ||
    input.consecutiveFailures >= 2 ||
    (input.attempts >= 2 && input.failedRecalls > input.successfulRecalls)
  ) {
    return "weak";
  }

  if (input.strength >= 75 && input.successfulRecalls >= 3) {
    return "strong";
  }

  return "steady";
}
