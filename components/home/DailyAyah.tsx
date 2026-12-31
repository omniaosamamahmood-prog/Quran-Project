import { getLocale, getTranslations } from "next-intl/server";
import { HomePanel } from "@/components/home/HomePanel";
import { BookIcon } from "@/components/ui/icons";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { cn } from "@/lib/cn";
import { getDailyAyah, getPageForAyah } from "@/lib/quran";

export async function DailyAyah() {
  const t = await getTranslations("Home.dailyAyah");
  const isArabic = (await getLocale()) === "ar";
  const ayah = getDailyAyah();
  const pageNumber = ayah
    ? getPageForAyah(ayah.surahNumber, ayah.ayahNumber)
    : undefined;
  const href =
    ayah && pageNumber
      ? `/quran/page/${pageNumber}#ayah-${ayah.surahNumber}-${ayah.ayahNumber}`
      : "/quran";

  return (
    <HomePanel
      href={href}
      action={ayah ? t("action") : t("fallbackAction")}
      icon={
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-emerald">
          <BookIcon className="h-5 w-5" />
        </span>
      }
      title={
        <SectionHeading
          markAfter
          className={cn("justify-start", isArabic && "font-naskh")}
        >
          {t("title")}
        </SectionHeading>
      }
    >
      {ayah ? (
        <>
          <p
            className={cn(
              "text-sm font-medium text-emerald-deep",
              isArabic && "font-naskh",
            )}
          >
            {t("meta", {
              surahName: ayah.surahName,
              ayahNumber: ayah.ayahNumber,
            })}
          </p>
          <p
            lang="ar"
            dir="rtl"
            translate="no"
            className="notranslate mt-3 font-quran text-[1.35rem] leading-[2.1] text-ink sm:text-[1.5rem] sm:leading-[2.2]"
          >
            {ayah.text}
          </p>
        </>
      ) : (
        <p className="text-sm leading-relaxed text-muted">{t("errorDescription")}</p>
      )}
    </HomePanel>
  );
}
