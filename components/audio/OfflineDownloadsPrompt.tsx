"use client";

import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { HeadphonesIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import {
  getDeviceOfflineServerSnapshot,
  getDeviceOfflineSnapshot,
  subscribeDeviceOffline,
} from "@/lib/pwa/offline";

type OfflineDownloadsPromptProps = {
  variant?: "banner" | "card";
};

export function useDeviceOffline() {
  return useSyncExternalStore(
    subscribeDeviceOffline,
    getDeviceOfflineSnapshot,
    getDeviceOfflineServerSnapshot,
  );
}

export function OfflineDownloadsPrompt({
  variant = "banner",
}: OfflineDownloadsPromptProps) {
  const t = useTranslations("Audio.offlineListen");
  const isArabic = useLocale() === "ar";
  const pathname = usePathname();
  const offline = useDeviceOffline();
  const onDownloadsPage = pathname === "/listen/downloads";
  const onListenPage = pathname === "/listen";

  if (!offline) {
    return null;
  }

  if (variant === "banner" && onListenPage) {
    return null;
  }

  if (variant === "banner" && onDownloadsPage) {
    return (
      <div
        role="status"
        className="border-b border-line bg-sage/70 px-3 py-2.5 sm:px-6"
      >
        <p
          className={cn(
            "mx-auto max-w-[75rem] text-sm text-emerald-deep",
            isArabic && "leading-relaxed",
          )}
        >
          {t("onDownloads")}
        </p>
      </div>
    );
  }

  const action = (
    <Link
      href="/listen/downloads"
      className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-emerald px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-deep"
    >
      {t("action")}
    </Link>
  );

  if (variant === "card") {
    return (
      <div
        role="status"
        className="rounded-2xl border border-line bg-sage/50 px-4 py-4 shadow-card sm:px-5"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface text-emerald">
            <HeadphonesIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "font-semibold text-ink",
                isArabic ? "font-naskh text-[1.0625rem]" : "text-sm",
              )}
            >
              {t("title")}
            </p>
            <p
              className={cn(
                "mt-1 text-sm leading-relaxed text-muted",
                isArabic && "leading-loose",
              )}
            >
              {t("description")}
            </p>
            <div className="mt-3">{action}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="border-b border-line bg-sage/70 px-3 py-2.5 sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-[75rem] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <p
          className={cn(
            "text-sm text-emerald-deep",
            isArabic && "leading-relaxed",
          )}
        >
          {t("banner")}
        </p>
        {action}
      </div>
    </div>
  );
}
