import { getLocale, getTranslations } from "next-intl/server";
import { HomePanel } from "@/components/home/HomePanel";
import { ReviewIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { loadWeeklyHomeActivity } from "@/lib/memorization/weekly-home";

type WeeklyActivityProps = {
  isAuthenticated: boolean;
};

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-sage px-3 py-2.5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 text-sm font-semibold leading-snug text-ink">{value}</p>
    </div>
  );
}

export async function WeeklyActivity({ isAuthenticated }: WeeklyActivityProps) {
  const t = await getTranslations("Home.weeklyActivity");
  const isArabic = (await getLocale()) === "ar";

  let failed = false;
  let reviewsCompleted = 0;
  let ayahsPracticed = 0;
  let goalTitle: string | null = null;
  let goalPercent: number | null = null;

  if (isAuthenticated) {
    try {
      const result = await loadWeeklyHomeActivity();
      if (!result.ok) {
        failed = true;
      } else {
        reviewsCompleted = result.activity.reviewsCompleted;
        ayahsPracticed = result.activity.ayahsPracticed;
        if (result.activity.goal) {
          goalTitle = result.activity.goal.goal.title;
          goalPercent = result.activity.goal.percent;
        }
      }
    } catch {
      failed = true;
    }
  }

  return (
    <HomePanel
      href="/memorization"
      action={isAuthenticated ? t("action") : t("guestAction")}
      icon={
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-emerald">
          <ReviewIcon className="h-5 w-5" />
        </span>
      }
      title={
        <h2
          className={cn(
            "font-semibold text-ink",
            isArabic ? "font-naskh text-[1.0625rem]" : "text-[0.9375rem]",
          )}
        >
          {t("title")}
        </h2>
      }
    >
      {failed ? (
        <p className="text-sm leading-relaxed text-muted">{t("errorDescription")}</p>
      ) : null}

      {!failed && !isAuthenticated ? (
        <p className="text-sm leading-relaxed text-muted">{t("guestDescription")}</p>
      ) : null}

      {!failed && isAuthenticated ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Fact
            label={t("reviewsLabel")}
            value={t("reviewsValue", { count: reviewsCompleted })}
          />
          <Fact
            label={t("practicedLabel")}
            value={t("practicedValue", { count: ayahsPracticed })}
          />
          <Fact
            label={t("goalLabel")}
            value={
              goalTitle && goalPercent != null
                ? t("goalValue", { title: goalTitle, percent: goalPercent })
                : t("noGoal")
            }
          />
        </div>
      ) : null}
    </HomePanel>
  );
}
