import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { HomePanel } from "@/components/home/HomePanel";
import { HeartIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { listFavoritesResult } from "@/lib/favorites";
import { getAyah, getPageForAyah } from "@/lib/quran";

type HomeFavoritesProps = {
  isAuthenticated: boolean;
};

const RECENT_LIMIT = 3;

export async function HomeFavorites({ isAuthenticated }: HomeFavoritesProps) {
  const t = await getTranslations("Home.favorites");
  const isArabic = (await getLocale()) === "ar";

  let failed = false;
  let items: Array<{
    id: number;
    surahNumber: number;
    ayahNumber: number;
    surahName: string;
    text: string;
    href: string;
  }> = [];

  if (isAuthenticated) {
    try {
      const result = await listFavoritesResult();
      if (!result.ok) {
        failed = true;
      } else {
        items = result.rows.slice(0, RECENT_LIMIT).flatMap((row) => {
          const ayah = getAyah(row.surah_number, row.ayah_number);
          if (!ayah) {
            return [];
          }
          const pageNumber = getPageForAyah(row.surah_number, row.ayah_number);
          const href = pageNumber
            ? `/quran/page/${pageNumber}#ayah-${row.surah_number}-${row.ayah_number}`
            : `/quran/${row.surah_number}#ayah-${row.ayah_number}`;
          return [
            {
              id: row.id,
              surahNumber: row.surah_number,
              ayahNumber: row.ayah_number,
              surahName: ayah.surahName,
              text: ayah.text,
              href,
            },
          ];
        });
      }
    } catch {
      failed = true;
    }
  }

  const href = !isAuthenticated || items.length > 0 ? "/favorites" : "/quran";
  const action = !isAuthenticated
    ? t("guestAction")
    : items.length > 0
      ? t("openAction")
      : t("emptyAction");

  return (
    <HomePanel
      href={href}
      action={action}
      icon={
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-emerald">
          <HeartIcon className="h-5 w-5" />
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
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={item.id}>
              <Link href={item.href} className="block rounded-xl bg-sage px-3 py-2.5">
                <p
                  className={cn(
                    "text-xs font-medium text-emerald-deep",
                    isArabic && "font-naskh",
                  )}
                >
                  {t("itemMeta", {
                    surahName: item.surahName,
                    ayahNumber: item.ayahNumber,
                  })}
                </p>
                <p
                  lang="ar"
                  dir="rtl"
                  translate="no"
                  className="notranslate mt-1 line-clamp-2 font-quran text-[1.05rem] leading-[1.9] text-ink"
                >
                  {item.text}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </HomePanel>
  );
}
