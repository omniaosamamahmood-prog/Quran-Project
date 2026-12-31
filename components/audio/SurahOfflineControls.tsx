"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQuranAudio } from "@/components/audio/AudioProvider";
import {
  cancelSurahDownload,
  getDownloadedSurahListSnapshot,
  getSurahDownloadSnapshot,
  hydrateSurahDownloadState,
  listDownloadedSurahs,
  startSurahDownload,
  subscribeSurahDownloads,
} from "@/lib/audio-offline/download";
import { cn } from "@/lib/cn";

type SurahOption = {
  number: number;
  name: string;
  ayahCount: number;
};

type SurahOfflineControlsProps = {
  surahNumber: number;
  ayahCount: number;
  surahs: SurahOption[];
};

export function SurahOfflineControls({
  surahNumber,
  ayahCount,
  surahs,
}: SurahOfflineControlsProps) {
  const t = useTranslations("Audio");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const { reciterId } = useQuranAudio();
  const state = useSyncExternalStore(
    subscribeSurahDownloads,
    () => getSurahDownloadSnapshot(reciterId, surahNumber),
    () => getSurahDownloadSnapshot(reciterId, surahNumber),
  );
  const saved = useSyncExternalStore(
    subscribeSurahDownloads,
    () => getDownloadedSurahListSnapshot(reciterId),
    () => getDownloadedSurahListSnapshot(reciterId),
  );

  useEffect(() => {
    void (async () => {
      await hydrateSurahDownloadState(reciterId, surahNumber);
      await listDownloadedSurahs(reciterId);
    })();
  }, [reciterId, surahNumber]);

  const progress =
    state.total > 0 ? Math.round((state.completed / state.total) * 100) : 0;
  const statusLabel = useMemo(() => {
    if (state.status === "downloading") {
      return t("downloadingSurah", {
        completed: state.completed,
        total: state.total || ayahCount,
      });
    }
    if (state.status === "downloaded") {
      return t("downloadedSurah");
    }
    if (state.status === "failed") {
      return state.error === "quota" ? t("downloadQuota") : t("downloadFailed");
    }
    return t("downloadReciterNote");
  }, [ayahCount, state, t]);

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-line-soft bg-canvas/70 px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        {state.status === "downloading" ? (
          <button
            type="button"
            onClick={() => cancelSurahDownload(reciterId, surahNumber)}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-emerald-deep hover:bg-sage/70"
          >
            {t("cancelDownload")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              void startSurahDownload(reciterId, surahNumber);
            }}
            disabled={state.status === "downloaded"}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald/20 bg-surface px-3 py-2 text-sm font-semibold text-emerald-deep hover:bg-sage/70 disabled:opacity-60"
          >
            {state.status === "failed" ? t("retryDownload") : t("downloadSurah")}
          </button>
        )}
        <p
          className={cn("text-sm text-muted", isArabic && "leading-relaxed")}
          role={state.status === "failed" ? "alert" : undefined}
        >
          {statusLabel}
        </p>
      </div>

      {state.status === "downloading" || state.completed > 0 ? (
        <div>
          <div className="mb-1 flex items-center justify-between text-xs text-muted">
            <span>{t("downloadProgress")}</span>
            <span>
              {state.completed}/{state.total || ayahCount}
            </span>
          </div>
          <div
            className="h-2 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-label={t("downloadProgress")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div
              className="h-full bg-emerald transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      ) : null}

      <div>
        <p className="text-xs font-medium text-muted">{t("downloadedList")}</p>
        {saved.length === 0 ? (
          <p
            className={cn(
              "mt-1 text-sm text-muted",
              isArabic && "leading-relaxed",
            )}
          >
            {t("downloadedListEmpty")}
          </p>
        ) : (
          <ul className="mt-1 space-y-1 text-sm text-ink">
            {saved.map((item) => {
              const surah = surahs.find(
                (entry) => entry.number === item.surahNumber,
              );
              return (
                <li key={`${item.reciterId}:${item.surahNumber}`}>
                  {item.surahNumber}. {surah?.name ?? item.surahNumber}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
