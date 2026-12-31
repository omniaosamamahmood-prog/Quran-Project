"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { submitReviewRating } from "@/app/actions/review";
import { submitAyahAssessment } from "@/app/actions/sessions";
import { ListenAyahButton } from "@/components/audio/ListenAyahButton";
import { useActiveQuranAyah, useQuranAudio } from "@/components/audio/AudioProvider";
import { cn } from "@/lib/cn";
import {
  MEMORIZATION_REPEAT_COUNTS,
  type MemorizationRepeatCount,
} from "@/lib/audio-repeat";
import {
  createClientId,
  queueAssessment,
  updateQueuedAssessment,
} from "@/lib/memorization/offline-store";
import { isDeviceOffline } from "@/lib/pwa/offline";
import type { AyahSessionCard } from "@/lib/memorization/review-cards";
import type { ReviewRating } from "@/types/review";

const RECALL_PAUSE_MS = 3000;

type PracticeSessionProps = {
  mode: "practice" | "review";
  cards: AyahSessionCard[];
  sessionId: string | null;
  startIndex: number;
  schemaReady: boolean;
  exitHref: string;
};

export function PracticeSession({
  mode,
  cards,
  sessionId,
  startIndex,
  schemaReady,
  exitHref,
}: PracticeSessionProps) {
  const t = useTranslations("Memorization");
  const reviewT = useTranslations("Review");
  const activeAyah = useActiveQuranAyah();
  const { pause, updateRepeatSession } = useQuranAudio();
  const [index, setIndex] = useState(
    Math.min(Math.max(0, startIndex), Math.max(0, cards.length - 1)),
  );
  const [revealedIndex, setRevealedIndex] = useState<number | null>(null);
  const [readyIndex, setReadyIndex] = useState<number | null>(null);
  const [repeatCount, setRepeatCount] = useState<MemorizationRepeatCount>(1);
  const [completed, setCompleted] = useState(cards.length === 0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [isPending, startTransition] = useTransition();

  const current = !completed && index < cards.length ? cards[index] : null;
  const revealed = revealedIndex === index;
  const recallReady = readyIndex === index;
  const progressLabel = current
    ? t("session.progress", { current: index + 1, total: cards.length })
    : null;

  useEffect(() => {
    const timer = window.setTimeout(() => setReadyIndex(index), RECALL_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [index, completed]);

  const isActive = useMemo(() => {
    if (!current || !activeAyah) return false;
    return (
      activeAyah.surahNumber === current.surahNumber &&
      activeAyah.ayahNumber === current.ayahNumber
    );
  }, [activeAyah, current]);

  function handleRate(rating: ReviewRating) {
    if (!current || revealedIndex !== index) return;
    setError("");
    setNotice("");

    const clientId = createClientId();
    const queuedAt = new Date().toISOString();
    const nextIndex = index + 1;
    const completeSession = nextIndex >= cards.length;

    if (!schemaReady) {
      if (mode === "review" && current.reviewId) {
        const unitCards = cards.filter((card) => card.reviewId === current.reviewId);
        const lastOfUnit = unitCards[unitCards.length - 1]?.key === current.key;
        if (!lastOfUnit) {
          pause();
          if (completeSession) setCompleted(true);
          else setIndex(nextIndex);
          return;
        }
        startTransition(async () => {
          const result = await submitReviewRating(current.reviewId!, rating);
          if (!result.ok) {
            setError(
              result.error === "auth_required"
                ? reviewT("errors.authRequired")
                : reviewT("errors.rateFailed"),
            );
            return;
          }
          pause();
          if (completeSession) setCompleted(true);
          else setIndex(nextIndex);
        });
        return;
      }
      setNotice(t("session.localOnly"));
      pause();
      if (completeSession) setCompleted(true);
      else setIndex(nextIndex);
      return;
    }

    if (isDeviceOffline()) {
      queueAssessment({
        clientId,
        memorizationId: current.memorizationId,
        sessionId,
        surahNumber: current.surahNumber,
        ayahNumber: current.ayahNumber,
        rating,
        queuedAt,
        status: "pending",
      });
      setNotice(t("session.queuedOffline"));
      pause();
      if (completeSession) {
        setCompleted(true);
        return;
      }
      setIndex(nextIndex);
      return;
    }

    startTransition(async () => {
      let result: Awaited<ReturnType<typeof submitAyahAssessment>>;
      try {
        result = await submitAyahAssessment({
          memorizationId: current.memorizationId,
          sessionId,
          clientId,
          surahNumber: current.surahNumber,
          ayahNumber: current.ayahNumber,
          rating,
          queuedAt,
          nextIndex,
          completeSession,
        });
      } catch {
        if (isDeviceOffline()) {
          queueAssessment({
            clientId,
            memorizationId: current.memorizationId,
            sessionId,
            surahNumber: current.surahNumber,
            ayahNumber: current.ayahNumber,
            rating,
            queuedAt,
            status: "pending",
          });
          setNotice(t("session.queuedOffline"));
          if (completeSession) setCompleted(true);
          else setIndex(nextIndex);
          return;
        }
        setError(t("errors.actionFailed"));
        return;
      }

      if (!result.ok) {
        if (result.error === "conflict") {
          updateQueuedAssessment(clientId, "conflict", "newer_server_assessment");
          setError(t("errors.conflict"));
          return;
        }
        if (result.error === "schema") {
          setError(t("errors.schema"));
          return;
        }
        if (result.error === "auth_required") {
          setError(t("errors.authRequired"));
          return;
        }
        setError(t("errors.actionFailed"));
        return;
      }

      pause();
      if (completeSession) {
        setCompleted(true);
        return;
      }
      setIndex(nextIndex);
    });
  }

  if (completed) {
    return (
      <div className="rounded-2xl border border-line bg-surface px-5 py-10 text-center sm:px-8">
        <p className="text-lg font-semibold text-ink">
          {mode === "review" ? reviewT("session.completeTitle") : t("session.completeTitle")}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {mode === "review"
            ? reviewT("session.completeDescription")
            : t("session.completeDescription")}
        </p>
        {notice ? <p className="mt-3 text-sm text-muted">{notice}</p> : null}
        <Link
          href={exitHref}
          className="mt-6 inline-flex rounded-xl bg-emerald px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-deep"
        >
          {t("session.back")}
        </Link>
      </div>
    );
  }

  if (!current) {
    return null;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <p>{progressLabel}</p>
        <Link href={exitHref} className="font-medium text-emerald hover:text-emerald-deep">
          {t("session.exit")}
        </Link>
      </div>

      <article className="rounded-2xl border border-line bg-surface px-5 py-6 sm:px-7 sm:py-8">
        <header className="text-center">
          <p className="text-sm font-medium text-emerald-deep">
            {t("unit.ayah", {
              name: current.titleSurahName,
              ayah: current.ayahNumber,
            })}
          </p>
        </header>

        {!revealed ? (
          <div className="mt-8 flex flex-col items-center gap-4">
            <p className="max-w-sm text-center text-sm leading-relaxed text-muted">
              {recallReady ? t("session.recallReady") : t("session.recallWait")}
            </p>
            <button
              type="button"
              onClick={() => setRevealedIndex(index)}
              disabled={!recallReady || isPending}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald px-6 text-sm font-semibold text-white shadow-card transition-colors hover:bg-emerald-deep disabled:opacity-60"
            >
              {t("session.reveal")}
            </button>
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            <div
              lang="ar"
              dir="rtl"
              translate="no"
              className={cn(
                "notranslate font-quran text-[1.5rem] leading-[2.2] text-ink sm:text-[1.75rem]",
                isActive && "rounded-lg bg-[rgba(184,148,74,0.2)] px-2",
              )}
            >
              {current.bismillah ? (
                <span className="mb-2 block text-center text-[1.02em]">
                  {current.bismillah}
                </span>
              ) : null}
              {current.text}
              <span className="ms-1 text-[0.65em] text-emerald-deep/80">
                ﴿{current.ayahNumber}﴾
              </span>
            </div>

            <div
              role="group"
              aria-label={t("repeat.label")}
              className="flex flex-wrap items-center justify-center gap-1.5"
            >
              <span className="text-xs font-medium text-muted">{t("repeat.label")}</span>
              {MEMORIZATION_REPEAT_COUNTS.map((count) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={repeatCount === count}
                  onClick={() => {
                    setRepeatCount(count);
                    if (!current) return;
                    updateRepeatSession(
                      current.surahNumber,
                      current.ayahNumber,
                      count,
                    );
                  }}
                  className={cn(
                    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-3 text-sm font-semibold",
                    repeatCount === count
                      ? "border-emerald bg-emerald text-white"
                      : "border-line bg-surface text-emerald-deep hover:bg-sage/70",
                  )}
                >
                  {t("repeat.option", { count })}
                </button>
              ))}
            </div>

            <div className="flex justify-center">
              <ListenAyahButton
                surahNumber={current.surahNumber}
                ayahNumber={current.ayahNumber}
                repeatCount={repeatCount}
              />
            </div>

            <div>
              <p className="mb-3 text-center text-sm text-muted">{t("session.ratePrompt")}</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {(["difficult", "good", "easy"] as const).map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    disabled={isPending}
                    onClick={() => handleRate(rating)}
                    className={cn(
                      "inline-flex min-h-11 items-center justify-center rounded-xl border px-3 text-sm font-semibold",
                      rating === "difficult" &&
                        "border-line bg-surface text-ink hover:bg-red-50 hover:text-red-800",
                      rating === "good" &&
                        "border-emerald/25 bg-sage/80 text-emerald-deep hover:bg-sage",
                      rating === "easy" && "border-emerald bg-emerald text-white hover:bg-emerald-deep",
                    )}
                  >
                    {reviewT(`ratings.${rating}`)}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-center">
              <Link
                href={current.mushafHref}
                className="text-sm font-medium text-emerald hover:text-emerald-deep"
              >
                {t("openInQuran")}
              </Link>
            </p>
          </div>
        )}

        {error ? (
          <p role="alert" className="mt-5 text-center text-xs leading-relaxed text-red-700">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="mt-3 text-center text-xs leading-relaxed text-muted">{notice}</p>
        ) : null}
      </article>
    </div>
  );
}
