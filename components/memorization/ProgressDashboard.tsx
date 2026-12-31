import { getLocale, getTranslations } from "next-intl/server";
import { cn } from "@/lib/cn";
import type { MemorizationDashboard } from "@/lib/memorization/dashboard";

function ActivityBars({
  days,
  label,
}: {
  days: { day: string; count: number }[];
  label: string;
}) {
  const max = Math.max(1, ...days.map((day) => day.count));
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <ol className="mt-2 flex h-16 items-end gap-1" aria-label={label}>
        {days.map((day) => (
          <li key={day.day} className="flex flex-1 flex-col items-center gap-1">
            <span
              className="w-full rounded-sm bg-emerald/70"
              style={{ height: `${Math.max(8, (day.count / max) * 100)}%` }}
              title={`${day.day}: ${day.count}`}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

export async function ProgressDashboard({
  dashboard,
}: {
  dashboard: MemorizationDashboard;
}) {
  const t = await getTranslations("Memorization");
  const isArabic = (await getLocale()) === "ar";

  const stats = [
    { label: t("dashboard.memorizedAyahs"), value: dashboard.memorizedAyahs },
    { label: t("dashboard.learningAyahs"), value: dashboard.learningAyahs },
    { label: t("dashboard.goalPercent"), value: `${dashboard.goalPercent}%` },
    { label: t("dashboard.dueToday"), value: dashboard.dueToday },
    { label: t("dashboard.overdue"), value: dashboard.overdue },
    { label: t("dashboard.weak"), value: dashboard.weakAyahs.length },
    { label: t("dashboard.strong"), value: dashboard.strongAyahs },
  ];

  return (
    <section className="space-y-4" aria-label={t("dashboard.label")}>
      <h2 className={cn("text-lg font-semibold text-emerald-deep", isArabic && "font-naskh")}>
        {t("dashboard.title")}
      </h2>

      {!dashboard.schemaReady ? (
        <p className="rounded-2xl border border-dashed border-line bg-surface/60 px-4 py-3 text-sm text-muted">
          {t("errors.schema")}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-line bg-surface px-3 py-3 text-center">
            <p className="text-2xl font-semibold text-ink">{stat.value}</p>
            <p className="mt-1 text-xs text-muted">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface px-4 py-4">
          <ActivityBars days={dashboard.weeklyMemorization} label={t("dashboard.weeklyMemorization")} />
        </div>
        <div className="rounded-2xl border border-line bg-surface px-4 py-4">
          <ActivityBars days={dashboard.weeklyReviews} label={t("dashboard.weeklyReviews")} />
        </div>
      </div>

      <p className="text-sm text-muted">
        {dashboard.recentSuccessRate == null
          ? t("dashboard.noTrend")
          : t("dashboard.trend", { percent: dashboard.recentSuccessRate })}
      </p>

      {dashboard.weakAyahs.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-emerald-deep">{t("dashboard.weakList")}</h3>
          <ul className="mt-2 space-y-1 text-sm text-ink">
            {dashboard.weakAyahs.map((ayah) => (
              <li key={`${ayah.surahNumber}:${ayah.ayahNumber}`}>
                {t("dashboard.weakItem", {
                  surah: ayah.surahNumber,
                  ayah: ayah.ayahNumber,
                  strength: ayah.strength,
                })}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted">{t("dashboard.noWeak")}</p>
      )}
    </section>
  );
}
