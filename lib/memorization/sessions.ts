import { createClient } from "@/lib/supabase/server";
import { ayahKey } from "@/lib/memorization/goal-progress";
import { isMissingSchemaError } from "@/lib/memorization/schema";
import { resolveMemorizationUnit } from "@/lib/memorization";
import {
  SESSION_ROW_COLUMNS,
  type MemorizationSessionRow,
  type SessionMode,
} from "@/types/memorization-system";
import type { MemorizationRow } from "@/types/memorization";

export async function loadActiveSession(
  mode: SessionMode,
  memorizationId?: number,
): Promise<
  | { ok: true; schemaReady: boolean; session: MemorizationSessionRow | null }
  | { ok: false }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: true, schemaReady: true, session: null };
  }

  let query = supabase
    .from("memorization_sessions")
    .select(SESSION_ROW_COLUMNS)
    .eq("user_id", user.id)
    .eq("mode", mode)
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(1);

  if (memorizationId != null) {
    query = query.eq("memorization_id", memorizationId);
  }

  const { data, error } = await query.maybeSingle();
  if (error) {
    if (isMissingSchemaError(error)) {
      return { ok: true, schemaReady: false, session: null };
    }
    return { ok: false };
  }

  return {
    ok: true,
    schemaReady: true,
    session: (data as MemorizationSessionRow | null) ?? null,
  };
}

export async function ensurePracticeSession(
  row: MemorizationRow,
): Promise<
  | { ok: true; schemaReady: boolean; session: MemorizationSessionRow | null }
  | { ok: false }
> {
  const existing = await loadActiveSession("practice", row.id);
  if (!existing.ok) {
    return existing;
  }
  if (!existing.schemaReady) {
    return existing;
  }
  if (existing.session) {
    return existing;
  }

  const resolved = resolveMemorizationUnit(row);
  if (!resolved) {
    return { ok: true, schemaReady: true, session: null };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: true, schemaReady: true, session: null };
  }

  const ayahKeys = resolved.ayahs.map((ayah) =>
    ayahKey(ayah.surahNumber, ayah.ayahNumber),
  );
  const { data, error } = await supabase
    .from("memorization_sessions")
    .insert({
      user_id: user.id,
      memorization_id: row.id,
      mode: "practice",
      ayah_keys: ayahKeys,
      current_index: 0,
      status: "active",
    })
    .select(SESSION_ROW_COLUMNS)
    .maybeSingle();

  if (error || !data) {
    return { ok: false };
  }

  return {
    ok: true,
    schemaReady: true,
    session: data as MemorizationSessionRow,
  };
}

export async function ensureReviewSession(
  ayahKeys: string[],
): Promise<
  | { ok: true; schemaReady: boolean; session: MemorizationSessionRow | null }
  | { ok: false }
> {
  const existing = await loadActiveSession("review");
  if (!existing.ok || !existing.schemaReady) {
    return existing;
  }

  const sameKeys =
    existing.session &&
    existing.session.ayah_keys.length === ayahKeys.length &&
    existing.session.ayah_keys.every((key, index) => key === ayahKeys[index]);

  if (existing.session && sameKeys) {
    return existing;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: true, schemaReady: true, session: null };
  }

  if (existing.session) {
    await supabase
      .from("memorization_sessions")
      .update({ status: "abandoned", updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("id", existing.session.id);
  }

  const { data, error } = await supabase
    .from("memorization_sessions")
    .insert({
      user_id: user.id,
      memorization_id: null,
      mode: "review",
      ayah_keys: ayahKeys,
      current_index: 0,
      status: "active",
    })
    .select(SESSION_ROW_COLUMNS)
    .maybeSingle();

  if (error || !data) {
    return { ok: false };
  }

  return {
    ok: true,
    schemaReady: true,
    session: data as MemorizationSessionRow,
  };
}
