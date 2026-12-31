"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { SearchIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { surahMatchesQuery } from "@/lib/surah-search";
import type { SurahSummary } from "@/types/quran";

type HomeSurahSearchProps = {
  surahs: SurahSummary[];
};

const RESULT_LIMIT = 6;
const POPULAR_SURAH_NUMBERS = [1, 2, 18, 36, 55, 67] as const;

export function HomeSurahSearch({ surahs }: HomeSurahSearchProps) {
  const t = useTranslations("Home.surahSearch");
  const quran = useTranslations("Quran");
  const isArabic = useLocale() === "ar";
  const [query, setQuery] = useState("");
  const trimmed = query.trim();

  const results = useMemo(() => {
    if (trimmed === "") {
      return [];
    }
    return surahs
      .filter((surah) => surahMatchesQuery(surah, trimmed))
      .slice(0, RESULT_LIMIT);
  }, [surahs, trimmed]);

  const popularSurahs = useMemo(
    () =>
      POPULAR_SURAH_NUMBERS.flatMap((number) => {
        const surah = surahs.find((item) => item.number === number);
        return surah ? [surah] : [];
      }),
    [surahs],
  );

  return (
    <section
      aria-labelledby="home-surah-search-heading"
      className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5"
    >
      <h2
        id="home-surah-search-heading"
        className={cn(
          "font-semibold text-ink",
          isArabic ? "font-naskh text-[1.0625rem]" : "text-[0.9375rem]",
        )}
      >
        {t("title")}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">{t("description")}</p>

      <div className="relative mt-3">
        <SearchIcon
          aria-hidden
          className="pointer-events-none absolute start-4 top-1/2 h-[1.125rem] w-[1.125rem] -translate-y-1/2 text-muted"
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label={quran("searchLabel")}
          placeholder={quran("searchPlaceholder")}
          className="h-12 w-full rounded-full border border-line bg-canvas ps-12 pe-5 text-sm text-ink transition-colors placeholder:text-muted hover:border-emerald/25 focus:border-emerald/40 focus:outline-none"
        />
      </div>

      {trimmed === "" && popularSurahs.length > 0 ? (
        <div className="mt-3">
          <p className="text-xs font-medium text-muted">{t("popular")}</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {popularSurahs.map((surah) => (
              <li key={surah.number}>
                <Link
                  href={`/quran/page/${surah.firstPage}`}
                  className="inline-flex min-h-10 items-center rounded-full border border-line bg-canvas px-3 text-sm text-ink transition-colors hover:border-emerald/30 hover:bg-sage"
                >
                  <span lang="ar" translate="no" className="notranslate font-naskh">
                    {surah.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {trimmed !== "" && results.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{quran("empty")}</p>
      ) : null}

      {results.length > 0 ? (
        <ul className="mt-3 divide-y divide-line-soft overflow-hidden rounded-xl border border-line">
          {results.map((surah) => (
            <li key={surah.number}>
              <Link
                href={`/quran/page/${surah.firstPage}`}
                className="flex items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:bg-sage"
              >
                <span className="min-w-0">
                  <span
                    lang="ar"
                    translate="no"
                    className="notranslate block truncate font-naskh text-[1.05rem] leading-[1.7] text-ink"
                  >
                    {surah.number}. {surah.name}
                  </span>
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {t("open")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
