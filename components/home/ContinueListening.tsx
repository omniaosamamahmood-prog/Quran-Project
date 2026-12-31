"use client";

import { useState, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useQuranAudio } from "@/components/audio/AudioProvider";
import { HomeActionCard } from "@/components/home/HomeActionCard";
import { HomePanel } from "@/components/home/HomePanel";
import { HeadphonesIcon } from "@/components/ui/icons";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { cn } from "@/lib/cn";
import {
  LISTEN_PROGRESS_EVENT,
  parseListenProgress,
  readListenProgress,
} from "@/lib/listen-progress";
import { V1_RECITERS } from "@/types/quran-audio";
import type { SurahSummary } from "@/types/quran";

type ContinueListeningProps = {
  surahs: SurahSummary[];
};

function Fact({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-sage px-3 py-2.5">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 text-sm font-semibold leading-snug text-ink">{value}</p>
    </div>
  );
}

function subscribeListenProgress(onStoreChange: () => void) {
  window.addEventListener(LISTEN_PROGRESS_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(LISTEN_PROGRESS_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getListenProgressSnapshot() {
  const progress = readListenProgress();
  return progress ? JSON.stringify(progress) : "empty";
}

function getServerListenProgressSnapshot() {
  return "pending";
}

export function ContinueListening({ surahs }: ContinueListeningProps) {
  const t = useTranslations("Home.continueListening");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const { playAyah, status, track } = useQuranAudio();
  const snapshot = useSyncExternalStore(
    subscribeListenProgress,
    getListenProgressSnapshot,
    getServerListenProgressSnapshot,
  );
  const [resumeError, setResumeError] = useState(false);

  const progress =
    snapshot === "pending" || snapshot === "empty"
      ? null
      : parseListenProgress(JSON.parse(snapshot) as unknown);
  const surah = progress
    ? surahs.find((item) => item.number === progress.surahNumber)
    : undefined;
  const reciter = progress
    ? V1_RECITERS.find((item) => item.id === progress.reciterId)
    : undefined;
  const hasProgress = Boolean(progress && surah && reciter);
  const reciterName = reciter
    ? isArabic
      ? reciter.nameAr
      : reciter.nameEn
    : "";

  const title = (
    <SectionHeading
      markAfter
      className={cn("justify-start", isArabic && "font-naskh")}
    >
      {t("title")}
    </SectionHeading>
  );

  const icon = (
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-emerald">
      <HeadphonesIcon className="h-5 w-5" />
    </span>
  );

  if (snapshot === "pending") {
    return (
      <HomePanel href="/listen" action={t("action")} icon={icon} title={title}>
        <p className="text-sm leading-relaxed text-muted">{t("loading")}</p>
      </HomePanel>
    );
  }

  if (!hasProgress || !progress || !surah) {
    return (
      <HomePanel href="/listen" action={t("action")} icon={icon} title={title}>
        <p className="text-sm leading-relaxed text-muted">{t("emptyDescription")}</p>
      </HomePanel>
    );
  }

  const resume = () => {
    setResumeError(false);
    void playAyah({
      surahNumber: progress.surahNumber,
      ayahNumber: progress.ayahNumber,
      reciterId: progress.reciterId,
    }).catch(() => {
      setResumeError(true);
    });
  };

  const alreadyPlaying =
    track?.surahNumber === progress.surahNumber &&
    track.ayahNumber === progress.ayahNumber &&
    track.reciterId === progress.reciterId &&
    (status === "playing" || status === "loading");

  return (
    <HomeActionCard
      icon={icon}
      title={title}
      action={alreadyPlaying ? t("playingAction") : t("resumeAction")}
      onAction={resume}
      disabled={status === "loading" && alreadyPlaying}
    >
      <div className="grid grid-cols-2 gap-2">
        <Fact label={t("factSurah")} value={surah.name} />
        <Fact label={t("factAyah")} value={progress.ayahNumber} />
        <div className="col-span-2">
          <Fact label={t("factReciter")} value={reciterName} />
        </div>
      </div>
      {resumeError || (status === "error" && alreadyPlaying) ? (
        <p className="mt-3 text-sm leading-relaxed text-muted">{t("errorDescription")}</p>
      ) : null}
      <p className="mt-3 text-center text-sm">
        <Link
          href="/listen"
          className="font-medium text-emerald transition-colors hover:text-emerald-deep"
        >
          {t("openListen")}
        </Link>
      </p>
    </HomeActionCard>
  );
}
