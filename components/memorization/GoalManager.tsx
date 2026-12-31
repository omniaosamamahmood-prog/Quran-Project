"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import {
  createMemorizationGoal,
  deleteMemorizationGoal,
  setMemorizationGoalStatus,
  updateMemorizationGoal,
} from "@/app/actions/goals";
import { cn } from "@/lib/cn";
import type { GoalProgressView } from "@/lib/memorization/dashboard";
import type { SurahSummary } from "@/types/quran";

type GoalManagerProps = {
  goals: GoalProgressView[];
  surahs: SurahSummary[];
  schemaReady: boolean;
};

export function GoalManager({ goals, surahs, schemaReady }: GoalManagerProps) {
  const t = useTranslations("Memorization");
  const locale = useLocale();
  const router = useRouter();
  const isArabic = locale === "ar";
  const [kind, setKind] = useState<"juz" | "surah" | "range">("juz");
  const [title, setTitle] = useState("");
  const [juzNumber, setJuzNumber] = useState(30);
  const [surahNumber, setSurahNumber] = useState(1);
  const [startSurah, setStartSurah] = useState(1);
  const [startAyah, setStartAyah] = useState(1);
  const [endSurah, setEndSurah] = useState(1);
  const [endAyah, setEndAyah] = useState(7);
  const [targetDate, setTargetDate] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  function refreshAfter(result: { ok: boolean; error?: string }) {
    if (!result.ok) {
      setError(
        result.error === "schema"
          ? t("errors.schema")
          : result.error === "auth_required"
            ? t("errors.authRequired")
            : t("errors.actionFailed"),
      );
      return;
    }
    setError("");
    setTitle("");
    setEditingId(null);
    setConfirmDeleteId(null);
    router.refresh();
  }

  function handleCreate() {
    setError("");
    startTransition(async () => {
      const result = await createMemorizationGoal({
        title: title || defaultTitle(),
        kind,
        juzNumber,
        surahNumber,
        startSurah,
        startAyah,
        endSurah,
        endAyah,
        targetDate: targetDate || null,
      });
      refreshAfter(result);
    });
  }

  function defaultTitle() {
    if (kind === "juz") return t("goals.defaultJuz", { juz: juzNumber });
    if (kind === "surah") {
      const surah = surahs.find((item) => item.number === surahNumber);
      return t("goals.defaultSurah", { name: surah?.name ?? String(surahNumber) });
    }
    return t("goals.defaultRange");
  }

  return (
    <section className="space-y-4">
      <header>
        <h2 className={cn("text-lg font-semibold text-emerald-deep", isArabic && "font-naskh")}>
          {t("goals.title")}
        </h2>
        <p className="mt-1 text-sm text-muted">{t("goals.description")}</p>
      </header>

      {!schemaReady ? (
        <p className="rounded-2xl border border-dashed border-line bg-surface/60 px-4 py-4 text-sm text-muted">
          {t("errors.schema")}
        </p>
      ) : (
        <form
          className="space-y-3 rounded-2xl border border-line bg-surface px-4 py-4"
          onSubmit={(event) => {
            event.preventDefault();
            handleCreate();
          }}
        >
          <label className="block text-sm">
            <span className="text-muted">{t("goals.titleLabel")}</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm"
              maxLength={120}
            />
          </label>

          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">{t("goals.kindLabel")}</legend>
            {(["juz", "surah", "range"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={kind === value}
                onClick={() => setKind(value)}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-semibold",
                  kind === value
                    ? "border-emerald bg-emerald text-white"
                    : "border-line text-emerald-deep",
                )}
              >
                {t(`goals.kind.${value}`)}
              </button>
            ))}
          </fieldset>

          {kind === "juz" ? (
            <label className="block text-sm">
              <span className="text-muted">{t("goals.juzLabel")}</span>
              <select
                value={juzNumber}
                onChange={(event) => setJuzNumber(Number(event.target.value))}
                className="mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2"
              >
                {Array.from({ length: 30 }, (_, index) => index + 1).map((number) => (
                  <option key={number} value={number}>
                    {t("goals.juzOption", { juz: number })}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {kind === "surah" ? (
            <label className="block text-sm">
              <span className="text-muted">{t("goals.surahLabel")}</span>
              <select
                value={surahNumber}
                onChange={(event) => setSurahNumber(Number(event.target.value))}
                className="mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2"
              >
                {surahs.map((surah) => (
                  <option key={surah.number} value={surah.number}>
                    {surah.number}. {surah.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {kind === "range" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="text-muted">{t("goals.startSurah")}</span>
                <select
                  value={startSurah}
                  onChange={(event) => setStartSurah(Number(event.target.value))}
                  className="mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2"
                >
                  {surahs.map((surah) => (
                    <option key={surah.number} value={surah.number}>
                      {surah.number}. {surah.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-muted">{t("goals.startAyah")}</span>
                <input
                  type="number"
                  min={1}
                  value={startAyah}
                  onChange={(event) => setStartAyah(Number(event.target.value))}
                  className="mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2"
                />
              </label>
              <label className="block text-sm">
                <span className="text-muted">{t("goals.endSurah")}</span>
                <select
                  value={endSurah}
                  onChange={(event) => setEndSurah(Number(event.target.value))}
                  className="mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2"
                >
                  {surahs.map((surah) => (
                    <option key={surah.number} value={surah.number}>
                      {surah.number}. {surah.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-muted">{t("goals.endAyah")}</span>
                <input
                  type="number"
                  min={1}
                  value={endAyah}
                  onChange={(event) => setEndAyah(Number(event.target.value))}
                  className="mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2"
                />
              </label>
            </div>
          ) : null}

          <label className="block text-sm">
            <span className="text-muted">{t("goals.targetDate")}</span>
            <input
              type="date"
              value={targetDate}
              onChange={(event) => setTargetDate(event.target.value)}
              className="mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2"
            />
          </label>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-11 items-center rounded-xl bg-emerald px-4 text-sm font-semibold text-white disabled:opacity-60"
          >
            {isPending ? t("updating") : t("goals.create")}
          </button>
        </form>
      )}

      {goals.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-4 py-5 text-center text-sm text-muted">
          {t("goals.empty")}
        </p>
      ) : (
        <ul className="space-y-3">
          {goals.map(({ goal, memorizedAyahs, totalAyahs, percent }) => (
            <li key={goal.id} className="rounded-2xl border border-line bg-surface px-4 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className={cn("font-medium text-emerald-deep", isArabic && "font-naskh")}>
                    {goal.title}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {t("goals.span", {
                      startSurah: goal.start_surah,
                      startAyah: goal.start_ayah,
                      endSurah: goal.end_surah,
                      endAyah: goal.end_ayah,
                    })}
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    {t("goals.progress", { done: memorizedAyahs, total: totalAyahs, percent })}
                  </p>
                  <p className="mt-1 text-xs text-muted">{t(`goals.status.${goal.status}`)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {goal.status === "active" ? (
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm"
                      onClick={() =>
                        startTransition(async () =>
                          refreshAfter(await setMemorizationGoalStatus(goal.id, "paused")),
                        )
                      }
                    >
                      {t("goals.pause")}
                    </button>
                  ) : null}
                  {goal.status === "paused" ? (
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm"
                      onClick={() =>
                        startTransition(async () =>
                          refreshAfter(await setMemorizationGoalStatus(goal.id, "active")),
                        )
                      }
                    >
                      {t("goals.resume")}
                    </button>
                  ) : null}
                  {goal.status !== "completed" ? (
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm"
                      onClick={() =>
                        startTransition(async () =>
                          refreshAfter(await setMemorizationGoalStatus(goal.id, "completed")),
                        )
                      }
                    >
                      {t("goals.complete")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm"
                    onClick={() => {
                      setEditingId(goal.id);
                      setTitle(goal.title);
                      setTargetDate(goal.target_date ?? "");
                    }}
                  >
                    {t("goals.edit")}
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm text-red-700"
                    onClick={() => setConfirmDeleteId(goal.id)}
                  >
                    {t("goals.delete")}
                  </button>
                </div>
              </div>

              {editingId === goal.id ? (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    className="flex-1 rounded-xl border border-line px-3 py-2 text-sm"
                    aria-label={t("goals.titleLabel")}
                  />
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(event) => setTargetDate(event.target.value)}
                    className="rounded-xl border border-line px-3 py-2 text-sm"
                    aria-label={t("goals.targetDate")}
                  />
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center rounded-xl bg-emerald px-3 text-sm font-semibold text-white"
                    onClick={() =>
                      startTransition(async () =>
                        refreshAfter(
                          await updateMemorizationGoal({
                            goalId: goal.id,
                            title,
                            targetDate: targetDate || null,
                          }),
                        ),
                      )
                    }
                  >
                    {t("goals.save")}
                  </button>
                </div>
              ) : null}

              {confirmDeleteId === goal.id ? (
                <div className="mt-3 rounded-xl border border-line bg-canvas px-3 py-3">
                  <p className="text-sm text-ink">{t("goals.deleteConfirm")}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm"
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      {t("removeDialog.cancel")}
                    </button>
                    <button
                      type="button"
                      className="inline-flex min-h-11 items-center rounded-xl bg-red-700 px-3 text-sm font-semibold text-white"
                      onClick={() =>
                        startTransition(async () =>
                          refreshAfter(await deleteMemorizationGoal(goal.id)),
                        )
                      }
                    >
                      {t("goals.delete")}
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}
