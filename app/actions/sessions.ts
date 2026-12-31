"use server";

import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { recordAyahAssessment } from "@/lib/memorization/assess";
import { getAyah } from "@/lib/quran";

export type SessionActionResult =
  | { ok: true; duplicate?: boolean }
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

async function revalidateSessions() {
  const locale = await getLocale();
  revalidatePath(`/${locale}/memorization`);
  revalidatePath(`/${locale}/review`);
  revalidatePath(`/${locale}/review/session`);
}

export async function submitAyahAssessment(input: {
  memorizationId: number | null;
  sessionId: string | null;
  clientId: string;
  surahNumber: number;
  ayahNumber: number;
  rating: string;
  queuedAt?: string;
  nextIndex?: number;
  completeSession?: boolean;
}): Promise<SessionActionResult> {
  if (!getAyah(Number(input.surahNumber), Number(input.ayahNumber))) {
    return { ok: false, error: "invalid" };
  }

  const result = await recordAyahAssessment({
    memorizationId: input.memorizationId,
    sessionId: input.sessionId,
    clientId: input.clientId,
    surahNumber: Number(input.surahNumber),
    ayahNumber: Number(input.ayahNumber),
    rating: input.rating,
    queuedAt: input.queuedAt,
  });

  if (!result.ok) {
    return result;
  }

  if (input.sessionId) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await supabase
        .from("memorization_sessions")
        .update({
          current_index: Math.max(0, Number(input.nextIndex) || 0),
          status: input.completeSession ? "completed" : "active",
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id)
        .eq("id", input.sessionId);
    }
  }

  await revalidateSessions();
  return { ok: true, duplicate: result.duplicate };
}

export async function saveSessionIndex(
  sessionId: string,
  currentIndex: number,
): Promise<SessionActionResult> {
  if (!sessionId || !Number.isInteger(currentIndex) || currentIndex < 0) {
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
    .from("memorization_sessions")
    .update({
      current_index: currentIndex,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .eq("id", sessionId)
    .eq("status", "active")
    .select("id")
    .maybeSingle();

  if (error) {
    return { ok: false, error: "failed", code: error.code };
  }
  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true };
}
