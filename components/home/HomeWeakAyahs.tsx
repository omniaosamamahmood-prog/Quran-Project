import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { HomePanel } from "@/components/home/HomePanel";
import { MemorizeIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { loadMemorizationRows } from "@/lib/memorization";
import { loadAyahPerformance } from "@/lib/memorization/dashboard";
import { classifyAyahStrength } from "@/lib/memorization/strength";
import { getAyah, getPageForAyah } from "@/lib/quran";
import { memorizationRowCoversPageAyah } from "@/types/memorization";

type HomeWeakAyahsProps = {
  isAuthenticated: boolean;
};

const WEAK_LIMIT = 3;

export async function HomeWeakAyahs({ isAuthenticated }: HomeWeakAyahsProps) {
  const t = await getTranslations("Home.weakAyahs");
  const isArabic = (await getLocale()) === "ar";

  let failed = false;
  let items: Array<{
    surahNumber: number;
    ayahNumber: number;
    surahName: string;
    practiceHref: string;
  }> = [];

  if (isAuthenticated) {
    try {
      const [performanceResult, rowsResult] = await Promise.all([
        loadAyahPerformance(),
        loadMemorizationRows(),
      ]);

      if (!performanceResult.ok || !rowsResult.ok) {
        failed = true;
      } else {
        items = performanceResult.rows
          .filter(
            (row) =>
              classifyAyahStrength({
                attempts: row.attempts,
                successfulRecalls: row.successful_recalls,
                failedRecalls: row.failed_recalls,
                consecutiveFailures: row.consecutive_failures,
                strength: row.strength,
                lastRating: row.last_rating,
              }) === "weak",
          )
          .sort((a, b) => a.strength - b.strength)
          .slice(0, WEAK_LIMIT)
          .flatMap((row) => {
            const ayah = getAyah(row.surah_number, row.ayah_number);
            if (!ayah) {
              return [];
            }

            const pageNumber = getPageForAyah(row.surah_number, row.ayah_number);
            const covering = pageNumber
              ? rowsResult.rows.find((unit) =>
                  memorizationRowCoversPageAyah(
                    unit,
                    {
                      surahNumber: row.surah_number,
                      ayahNumber: row.ayah_number,
                    },
                    pageNumber,
                  ),
                )
              : undefined;
            const mushafHref = pageNumber
              ? `/quran/page/${pageNumber}#ayah-${row.surah_number}-${row.ayah_number}`
              : `/quran/${row.surah_number}#ayah-${row.ayah_number}`;

            return [
              {
                surahNumber: row.surah_number,
                ayahNumber: row.ayah_number,
                surahName: ayah.surahName,
                practiceHref: covering
                  ? `/memorization/practice/${covering.id}`
                  : mushafHref,
              },
            ];
          });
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
          <MemorizeIcon className="h-5 w-5" />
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

      {!failed && isAuthenticated && items.length === 0 ? (
        <p className="text-sm leading-relaxed text-muted">{t("emptyDescription")}</p>
      ) : null}

      {!failed && items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={`${item.surahNumber}:${item.ayahNumber}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-sage px-3 py-2.5"
            >
              <p
                className={cn(
                  "min-w-0 text-sm font-medium text-ink",
                  isArabic && "font-naskh",
                )}
              >
                {t("itemMeta", {
                  surahName: item.surahName,
                  ayahNumber: item.ayahNumber,
                })}
              </p>
              <Link
                href={item.practiceHref}
                className="shrink-0 text-sm font-medium text-emerald transition-colors hover:text-emerald-deep"
              >
                {t("practice")}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </HomePanel>
  );
}
