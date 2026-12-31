"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { HomePanel } from "@/components/home/HomePanel";
import { HeadphonesIcon } from "@/components/ui/icons";
import { loadAudioStorageInventory } from "@/lib/audio-offline/inventory";
import { cn } from "@/lib/cn";

type LoadState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; downloadedSurahCount: number; reciterCount: number };

export function OfflineListeningStatus() {
  const t = useTranslations("Home.offlineListening");
  const isArabic = useLocale() === "ar";
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    loadAudioStorageInventory()
      .then((inventory) => {
        if (!cancelled) {
          setState({
            status: "ready",
            downloadedSurahCount: inventory.downloadedSurahCount,
            reciterCount: inventory.reciterCount,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState({ status: "error" });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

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
      <HeadphonesIcon className="h-5 w-5" />
    </span>
  );

  return (
    <HomePanel
      href="/listen/downloads"
      action={t("action")}
      icon={icon}
      title={title}
    >
      {state.status === "loading" ? (
        <p className="text-sm leading-relaxed text-muted">{t("loading")}</p>
      ) : null}

      {state.status === "error" ? (
        <p className="text-sm leading-relaxed text-muted">{t("errorDescription")}</p>
      ) : null}

      {state.status === "ready" && state.downloadedSurahCount === 0 ? (
        <p className="text-sm leading-relaxed text-muted">{t("emptyDescription")}</p>
      ) : null}

      {state.status === "ready" && state.downloadedSurahCount > 0 ? (
        <>
          <p
            className={cn(
              "font-medium text-ink",
              isArabic ? "text-[0.9375rem]" : "text-sm",
            )}
          >
            {t("ready", { count: state.downloadedSurahCount })}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {t("readyDescription", { reciters: state.reciterCount })}
          </p>
        </>
      ) : null}
    </HomePanel>
  );
}
