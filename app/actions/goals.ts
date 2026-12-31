"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { ayahsInSpan, juzSpan, surahSpan } from "@/lib/memorization/coverage";
import { compareAyah } from "@/lib/memorization/goal-progress";
import { isMissingSchemaError } from "@/lib/memorization/schema";
import { isGoalStatus, type GoalStatus } from "@/types/memorization-system";

export type GoalActionResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "auth_required"
        | "invalid"
        | "not_found"
        | "failed"
        | "permission"
        | "schema";
      code?: string;
    };

async function revalidateGoals() {
  const locale = await getLocale();
  revalidatePath(`/${locale}/memorization`);
  revalidatePath(`/${locale}/review`);
}

function mapError(code: string | undefined, message?: string): GoalActionResult {
  if (isMissingSchemaError({ code, message })) {
    return { ok: false, error: "schema", code };
  }
  if (code === "42501" || code === "PGRST301") {
    return { ok: false, error: "permission", code };
  }
  return { ok: false, error: "failed", code };
}

function normalizeTitle(title: string) {
  const trimmed = title.trim();
  if (trimmed.length < 1 || trimmed.length > 120) {
    return null;
  }
  return trimmed;
}

function normalizeDate(value: string | null | undefined) {
  if (!value) {
    return null;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return undefined;
  }
  return value;
}

export async function createMemorizationGoal(input: {
  title: string;
  kind: "juz" | "surah" | "range";
  juzNumber?: number;
  surahNumber?: number;
  startSurah?: number;
  startAyah?: number;
  endSurah?: number;
  endAyah?: number;
  targetDate?: string | null;
}): Promise<GoalActionResult> {
  const title = normalizeTitle(input.title);
  const targetDate = normalizeDate(input.targetDate ?? null);
  if (!title || targetDate === undefined) {
    return { ok: false, error: "invalid" };
  }

  let start = { surahNumber: 0, ayahNumber: 0 };
  let end = { surahNumber: 0, ayahNumber: 0 };

  if (input.kind === "juz") {
    const span = juzSpan(Number(input.juzNumber));
    if (!span) return { ok: false, error: "invalid" };
    start = span.start;
    end = span.end;
  } else if (input.kind === "surah") {
    const span = surahSpan(Number(input.surahNumber));
    if (!span) return { ok: false, error: "invalid" };
    start = span.start;
    end = span.end;
  } else {
    start = {
      surahNumber: Number(input.startSurah),
      ayahNumber: Number(input.startAyah),
    };
    end = {
      surahNumber: Number(input.endSurah),
      ayahNumber: Number(input.endAyah),
    };
  }

  if (ayahsInSpan(start, end).length === 0 || compareAyah(start, end) > 0) {
    return { ok: false, error: "invalid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "auth_required" };
  }

  const { error } = await supabase.from("memorization_goals").insert({
    user_id: user.id,
    title,
    start_surah: start.surahNumber,
    start_ayah: start.ayahNumber,
    end_surah: end.surahNumber,
    end_ayah: end.ayahNumber,
    target_date: targetDate,
    status: "active",
  });

  if (error) {
    return mapError(error.code, error.message);
  }

  await revalidateGoals();
  return { ok: true };
}

export async function updateMemorizationGoal(input: {
  goalId: number;
  title: string;
  targetDate?: string | null;
}): Promise<GoalActionResult> {
  const id = Number(input.goalId);
  const title = normalizeTitle(input.title);
  const targetDate = normalizeDate(input.targetDate ?? null);
  if (!Number.isInteger(id) || id < 1 || !title || targetDate === undefined) {
    return { ok: false, error: "invalid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "auth_required" };
  }

  const { data, error } = await supabase
    .from("memorization_goals")
    .update({
      title,
      target_date: targetDate,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return mapError(error.code, error.message);
  }
  if (!data) {
    return { ok: false, error: "not_found" };
  }

  await revalidateGoals();
  return { ok: true };
}

export async function setMemorizationGoalStatus(
  goalId: number,
  status: string,
): Promise<GoalActionResult> {
  const id = Number(goalId);
  if (!Number.isInteger(id) || id < 1 || !isGoalStatus(status)) {
    return { ok: false, error: "invalid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "auth_required" };
  }

  const next: GoalStatus = status;
  const { data, error } = await supabase
    .from("memorization_goals")
    .update({ status: next, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error) {
    return mapError(error.code, error.message);
  }
  if (!data) {
    return { ok: false, error: "not_found" };
  }

  await revalidateGoals();
  return { ok: true };
}

export async function deleteMemorizationGoal(
  goalId: number,
): Promise<GoalActionResult> {
  const id = Number(goalId);
  if (!Number.isInteger(id) || id < 1) {
    return { ok: false, error: "invalid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "auth_required" };
  }

  const { error, count } = await supabase
    .from("memorization_goals")
    .delete({ count: "exact" })
    .eq("user_id", user.id)
    .eq("id", id);

  if (error) {
    return mapError(error.code, error.message);
  }
  if (count === 0) {
    return { ok: false, error: "not_found" };
  }

  await revalidateGoals();
  return { ok: true };
}
