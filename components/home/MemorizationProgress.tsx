import { getLocale, getTranslations } from "next-intl/server";
import { GraduationCapIcon } from "@/components/ui/icons";
import { HomePanel } from "@/components/home/HomePanel";
import { cn } from "@/lib/cn";
import { loadMemorizationRows } from "@/lib/memorization";
import { keysCoveredByUnits } from "@/lib/memorization/coverage";
import type { MemorizationRow } from "@/types/memorization";

type MemorizationProgressProps = {
  isAuthenticated: boolean;
};

export async function MemorizationProgress({
  isAuthenticated,
}: MemorizationProgressProps) {
  const t = await getTranslations("Home.memorizationProgress");
  const isArabic = (await getLocale()) === "ar";

  let rows: MemorizationRow[] | null = null;
  let failed = false;

  if (isAuthenticated) {
    try {
      const result = await loadMemorizationRows();
      if (result.ok) {
        rows = result.rows;
      } else {
        failed = true;
      }
    } catch {
      failed = true;
    }
  }

  const memorizedAyahs = rows ? keysCoveredByUnits(rows, "memorized").size : 0;
  const learningKeys = rows ? keysCoveredByUnits(rows, "learning") : new Set<string>();
  const memorizedKeys = rows ? keysCoveredByUnits(rows, "memorized") : new Set<string>();
  const learningAyahs = [...learningKeys].filter((key) => !memorizedKeys.has(key)).length;
  const hasUnits = Boolean(rows && rows.length > 0);

  return (
    <HomePanel
      href="/memorization"
      action={t("cta")}
      icon={
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-emerald">
          <GraduationCapIcon className="h-5 w-5" />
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
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          {t("errorDescription")}
        </p>
      ) : hasUnits ? (
        <dl className="mt-2.5 grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-sage px-3 py-2">
            <dt className="text-xs text-muted">{t("memorizedLabel")}</dt>
            <dd className="mt-0.5 text-sm font-medium leading-snug text-ink">
              {t("ayahCount", { count: memorizedAyahs })}
            </dd>
          </div>
          <div className="rounded-xl bg-sage px-3 py-2">
            <dt className="text-xs text-muted">{t("learningLabel")}</dt>
            <dd className="mt-0.5 text-sm font-medium leading-snug text-ink">
              {t("ayahCount", { count: learningAyahs })}
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          {isAuthenticated ? t("emptyDescription") : t("guestDescription")}
        </p>
      )}
    </HomePanel>
  );
}
