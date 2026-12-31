"use client";

import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { HomePanel } from "@/components/home/HomePanel";
import { LeafIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import {
  adhkarPeriodFromDate,
  type AdhkarDayPeriod,
} from "@/lib/adhkar-time";

type TimeAwareAdhkarCardProps = {
  available: boolean;
  itemCount: number;
  firstArabic: string | null;
};

function subscribeLocalHour(onStoreChange: () => void) {
  const timer = window.setInterval(onStoreChange, 60_000);
  window.addEventListener("focus", onStoreChange);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", onStoreChange);
  };
}

function getLocalPeriodSnapshot(): AdhkarDayPeriod {
  return adhkarPeriodFromDate(new Date());
}

function getServerPeriodSnapshot(): AdhkarDayPeriod | "pending" {
  return "pending";
}

export function TimeAwareAdhkarCard({
  available,
  itemCount,
  firstArabic,
}: TimeAwareAdhkarCardProps) {
  const t = useTranslations("Home.timeAwareAdhkar");
  const isArabic = useLocale() === "ar";
  const period = useSyncExternalStore(
    subscribeLocalHour,
    getLocalPeriodSnapshot,
    getServerPeriodSnapshot,
  );

  const title = (
    <h2
      className={cn(
        "font-semibold text-ink",
        isArabic ? "font-naskh text-[1.0625rem]" : "text-[0.9375rem]",
      )}
    >
      {t("title")}
    </h2>
  );

  const icon = (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-emerald">
      <LeafIcon className="h-5 w-5" />
    </span>
  );

  if (!available) {
    return (
      <HomePanel
        href="/adhkar"
        action={t("openAll")}
        icon={icon}
        title={title}
      >
        <p className="text-sm leading-relaxed text-muted">{t("errorDescription")}</p>
      </HomePanel>
    );
  }

  if (period === "pending") {
    return (
      <HomePanel
        href="/adhkar/morning-evening"
        action={t("open")}
        icon={icon}
        title={title}
      >
        <p className="text-sm leading-relaxed text-muted">{t("loading")}</p>
      </HomePanel>
    );
  }

  return (
    <HomePanel
      href="/adhkar/morning-evening"
      action={period === "morning" ? t("morningAction") : t("eveningAction")}
      icon={icon}
      title={title}
    >
      <p
        className={cn(
          "font-medium text-ink",
          isArabic ? "text-[0.9375rem]" : "text-sm",
        )}
      >
        {period === "morning" ? t("morningTitle") : t("eveningTitle")}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-muted">
        {period === "morning" ? t("morningDescription") : t("eveningDescription")}
      </p>
      <p className="mt-2 text-xs text-muted">{t("count", { count: itemCount })}</p>
      {firstArabic ? (
        <p
          lang="ar"
          dir="rtl"
          translate="no"
          className="notranslate mt-3 line-clamp-3 font-quran text-[1.15rem] leading-[2] text-ink"
        >
          {firstArabic}
        </p>
      ) : null}
    </HomePanel>
  );
}
