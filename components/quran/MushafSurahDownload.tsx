"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ReciterSelect } from "@/components/audio/ReciterSelect";
import { useQuranAudio } from "@/components/audio/AudioProvider";
import {
  cancelSurahDownload,
  getSurahDownloadSnapshot,
  hydrateSurahDownloadState,
  startSurahDownload,
  subscribeSurahDownloads,
} from "@/lib/audio-offline/download";
import { cn } from "@/lib/cn";

export type MushafDownloadSurah = {
  surahNumber: number;
  surahName: string;
};

type MushafSurahDownloadProps = {
  surahs: MushafDownloadSurah[];
};

function surahKey(surahs: MushafDownloadSurah[]) {
  return surahs.map((surah) => surah.surahNumber).join(",");
}

function MushafSurahDownloadButton({
  surahNumber,
  surahName,
}: MushafDownloadSurah) {
  const t = useTranslations("Audio");
  const pageT = useTranslations("Quran.pageReader");
  const { reciterId } = useQuranAudio();
  const state = useSyncExternalStore(
    subscribeSurahDownloads,
    () => getSurahDownloadSnapshot(reciterId, surahNumber),
    () => getSurahDownloadSnapshot(reciterId, surahNumber),
  );

  const downloading = state.status === "downloading";
  const failed = state.status === "failed";
  const progress =
    state.total > 0 ? Math.round((state.completed / state.total) * 100) : 0;
  const label = downloading
    ? t("cancelDownload")
    : failed
      ? pageT("retryShort")
      : pageT("downloadSurah", { name: surahName });
  const title = downloading
    ? t("downloadingSurah", {
        completed: state.completed,
        total: state.total,
      })
    : failed
      ? state.error === "quota"
        ? t("downloadQuota")
        : t("downloadFailed")
      : pageT("downloadHint");

  return (
    <div className="flex min-w-0 items-center gap-2">
      <button
        type="button"
        title={title}
        onClick={() => {
          if (downloading) {
            cancelSurahDownload(reciterId, surahNumber);
            return;
          }
          void startSurahDownload(reciterId, surahNumber);
        }}
        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-emerald/20 bg-canvas px-3 py-2 text-sm font-semibold text-emerald-deep transition-colors hover:bg-sage/70"
      >
        {label}
      </button>
      {downloading ? (
        <div className="flex min-w-[5.5rem] flex-col justify-center">
          <div
            className="h-1.5 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-label={title}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <div
              className="h-full bg-emerald transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="mt-0.5 text-[0.7rem] tabular-nums text-muted">
            {state.completed}/{state.total}
          </p>
        </div>
      ) : null}
      {failed ? (
        <p className="max-w-[10rem] text-xs text-muted" role="alert">
          {state.error === "quota" ? t("downloadQuota") : t("downloadFailed")}
        </p>
      ) : null}
    </div>
  );
}

export function MushafSurahDownload({ surahs }: MushafSurahDownloadProps) {
  const t = useTranslations("Quran.pageReader");
  const isArabic = useLocale() === "ar";
  const { reciterId, isPlayerVisible } = useQuranAudio();
  const pageSurahKey = surahKey(surahs);
  const hydrateKey = `${reciterId}:${pageSurahKey}`;
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const statusKey = useSyncExternalStore(
    subscribeSurahDownloads,
    () =>
      surahs
        .map(
          (surah) =>
            getSurahDownloadSnapshot(reciterId, surah.surahNumber).status,
        )
        .join(","),
    () => surahs.map(() => "idle").join(","),
  );
  const statuses = statusKey.split(",");
  const pendingSurahs = surahs.filter(
    (_, index) => statuses[index] !== "downloaded",
  );
  const hydrated = hydratedKey === hydrateKey;
  const hideBar = hydrated && pendingSurahs.length === 0;

  useEffect(() => {
    let cancelled = false;

    void Promise.all(
      surahs.map((surah) =>
        hydrateSurahDownloadState(reciterId, surah.surahNumber),
      ),
    ).then(() => {
      if (!cancelled) {
        setHydratedKey(hydrateKey);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [hydrateKey, reciterId, surahs]);

  useEffect(() => {
    const reader = document.querySelector<HTMLElement>(".mushaf-reader");
    if (!reader) return;
    reader.style.setProperty(
      "--player-reserve",
      isPlayerVisible ? "9.25rem" : "0px",
    );
    reader.dataset.downloadHidden = hideBar ? "true" : "false";
    return () => {
      reader.style.setProperty("--player-reserve", "0px");
      reader.dataset.downloadHidden = "false";
    };
  }, [hideBar, isPlayerVisible]);

  if (surahs.length === 0 || !hydrated || hideBar) {
    return null;
  }

  return (
    <section
      aria-label={t("downloadLabel")}
      title={t("downloadHint")}
      className="mushaf-surah-download rounded-2xl border border-line bg-surface px-3 py-2 shadow-card"
    >
      <div className="flex flex-wrap items-center gap-2">
        <p
          className={cn(
            "me-auto text-sm font-semibold text-ink",
            isArabic && "font-naskh",
          )}
        >
          {t("downloadLabel")}
        </p>
        <ReciterSelect compact className="w-full sm:w-52" />
        {pendingSurahs.map((surah) => (
          <MushafSurahDownloadButton
            key={surah.surahNumber}
            surahNumber={surah.surahNumber}
            surahName={surah.surahName}
          />
        ))}
      </div>
    </section>
  );
}
