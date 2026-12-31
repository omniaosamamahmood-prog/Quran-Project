"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  cancelAllSurahDownloads,
  cancelSurahDownload,
  refreshSurahDownloadsAfterStorageChange,
} from "@/lib/audio-offline/download";
import {
  deleteAllManagedAudio,
  deleteCachedAyahAudio,
  deleteDownloadedSurahAudio,
  formatAudioBytes,
  loadAudioStorageInventory,
} from "@/lib/audio-offline/inventory";
import type { AudioStorageInventory } from "@/lib/audio-offline/types";
import { useQuranAudio } from "@/components/audio/AudioProvider";
import { cn } from "@/lib/cn";
import { V1_RECITERS } from "@/types/quran-audio";

type SurahOption = {
  number: number;
  name: string;
  ayahCount: number;
};

type PendingDelete =
  | { kind: "surah"; reciterId: string; surahNumber: number }
  | { kind: "ayah"; reciterId: string; surahNumber: number; ayahNumber: number }
  | { kind: "all" };

type DownloadManagementClientProps = {
  surahs: SurahOption[];
};

function reciterLabel(reciterId: string, locale: string) {
  const reciter = V1_RECITERS.find((item) => item.id === reciterId);
  if (!reciter) {
    return reciterId;
  }
  return locale === "ar" ? reciter.nameAr : reciter.nameEn;
}

export function DownloadManagementClient({
  surahs,
}: DownloadManagementClientProps) {
  const t = useTranslations("Audio");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const { playAyah } = useQuranAudio();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [inventory, setInventory] = useState<AudioStorageInventory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = useState(false);

  const surahName = useCallback(
    (surahNumber: number) =>
      surahs.find((surah) => surah.number === surahNumber)?.name ??
      String(surahNumber),
    [surahs],
  );

  const refresh = useCallback(async () => {
    try {
      const next = await loadAudioStorageInventory();
      setInventory(next);
      setError(null);
    } catch {
      setInventory(null);
      setError(t("downloads.loadError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    void loadAudioStorageInventory()
      .then((next) => {
        if (!cancelled) {
          setInventory(next);
          setError(null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setInventory(null);
          setError(t("downloads.loadError"));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  useEffect(() => {
    if (!pendingDelete) {
      return;
    }
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !deleting) {
        event.preventDefault();
        setPendingDelete(null);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus();
      }
    };
  }, [deleting, pendingDelete]);

  async function confirmDelete() {
    if (!pendingDelete) {
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      if (pendingDelete.kind === "all") {
        cancelAllSurahDownloads();
        await deleteAllManagedAudio();
      } else if (pendingDelete.kind === "surah") {
        cancelSurahDownload(pendingDelete.reciterId, pendingDelete.surahNumber);
        await deleteDownloadedSurahAudio(
          pendingDelete.reciterId,
          pendingDelete.surahNumber,
        );
      } else {
        await deleteCachedAyahAudio(
          pendingDelete.surahNumber,
          pendingDelete.ayahNumber,
          pendingDelete.reciterId,
        );
      }
      await refreshSurahDownloadsAfterStorageChange();
      setPendingDelete(null);
      await refresh();
    } catch {
      setError(t("downloads.deleteError"));
    } finally {
      setDeleting(false);
    }
  }

  const empty =
    !loading &&
    inventory &&
    inventory.downloadedSurahCount === 0 &&
    inventory.individualAyahCount === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/listen"
          className="text-sm font-semibold text-emerald-deep hover:underline"
        >
          {t("downloads.backToListen")}
        </Link>
        {inventory &&
        (inventory.downloadedSurahCount > 0 ||
          inventory.individualAyahCount > 0) ? (
          <button
            type="button"
            onClick={() => setPendingDelete({ kind: "all" })}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-red-200 bg-surface px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
          >
            {t("downloads.deleteAll")}
          </button>
        ) : null}
      </div>

      {loading ? (
        <p className="text-sm text-muted">{t("downloads.loading")}</p>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {empty ? (
        <div className="rounded-2xl border border-line bg-surface px-4 py-8 text-center shadow-card">
          <p
            className={cn(
              "text-sm leading-relaxed text-muted",
              isArabic && "leading-loose",
            )}
          >
            {t("downloads.empty")}
          </p>
        </div>
      ) : null}

      {inventory && !empty ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2">
            <SummaryCard
              label={t("downloads.storageUsed")}
              value={formatAudioBytes(inventory.totalBytes)}
            />
            <SummaryCard
              label={t("downloads.downloadedSurahs")}
              value={String(inventory.downloadedSurahCount)}
            />
            <SummaryCard
              label={t("downloads.recitersWithAudio")}
              value={String(inventory.reciterCount)}
            />
            {inventory.individualAyahCount > 0 ? (
              <SummaryCard
                label={t("downloads.cachedAyahs")}
                value={String(inventory.individualAyahCount)}
              />
            ) : null}
          </section>

          <section className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
            <h2
              className={cn(
                "text-base font-semibold text-emerald-deep",
                isArabic && "font-naskh text-lg",
              )}
            >
              {t("downloads.downloadedSurahs")}
            </h2>
            {inventory.downloadedSurahs.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                {t("downloads.noDownloadedSurahs")}
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {inventory.downloadedSurahs.map((item) => (
                  <li
                    key={`${item.reciterId}:${item.surahNumber}`}
                    className="rounded-xl border border-line-soft bg-canvas/70 px-3 py-3"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p
                          className={cn(
                            "font-semibold text-ink",
                            isArabic && "font-naskh",
                          )}
                        >
                          {item.surahNumber}. {surahName(item.surahNumber)}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {reciterLabel(item.reciterId, locale)}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {t("downloads.ayahProgress", {
                            saved: item.savedAyahs,
                            total: item.totalAyahs,
                          })}
                          {" · "}
                          {formatAudioBytes(item.byteLength)}
                          {" · "}
                          {t("downloads.statusDownloaded")}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void playAyah({
                              surahNumber: item.surahNumber,
                              ayahNumber: 1,
                              reciterId: item.reciterId,
                            })
                          }
                          className="inline-flex min-h-10 items-center justify-center rounded-xl bg-emerald px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-deep"
                        >
                          {t("downloads.listenSurah")}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              kind: "surah",
                              reciterId: item.reciterId,
                              surahNumber: item.surahNumber,
                            })
                          }
                          className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-emerald-deep hover:bg-sage/70"
                        >
                          {t("downloads.deleteSurah")}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {inventory.partialSurahs.length > 0 ? (
            <section className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
              <h2
                className={cn(
                  "text-base font-semibold text-emerald-deep",
                  isArabic && "font-naskh text-lg",
                )}
              >
                {t("downloads.partialSurahs")}
              </h2>
              <ul className="mt-4 space-y-3">
                {inventory.partialSurahs.map((item) => (
                  <li
                    key={`partial:${item.reciterId}:${item.surahNumber}`}
                    className="rounded-xl border border-line-soft bg-canvas/70 px-3 py-3"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p
                          className={cn(
                            "font-semibold text-ink",
                            isArabic && "font-naskh",
                          )}
                        >
                          {item.surahNumber}. {surahName(item.surahNumber)}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {reciterLabel(item.reciterId, locale)}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {t("downloads.ayahProgress", {
                            saved: item.savedAyahs,
                            total: item.totalAyahs,
                          })}
                          {" · "}
                          {formatAudioBytes(item.byteLength)}
                          {" · "}
                          {t("downloads.statusPartial")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            kind: "surah",
                            reciterId: item.reciterId,
                            surahNumber: item.surahNumber,
                          })
                        }
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-emerald-deep hover:bg-sage/70"
                      >
                        {t("downloads.deleteSurah")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {inventory.individualAyahs.length > 0 ? (
            <section className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
              <h2
                className={cn(
                  "text-base font-semibold text-emerald-deep",
                  isArabic && "font-naskh text-lg",
                )}
              >
                {t("downloads.legacyAyahs")}
              </h2>
              <p
                className={cn(
                  "mt-2 text-sm leading-relaxed text-muted",
                  isArabic && "leading-loose",
                )}
              >
                {t("downloads.legacyAyahsDescription")}
              </p>
              <ul className="mt-4 space-y-3">
                {inventory.individualAyahs.map((item) => (
                  <li
                    key={`${item.reciterId}:${item.surahNumber}:${item.ayahNumber}`}
                    className="rounded-xl border border-line-soft bg-canvas/70 px-3 py-3"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p
                          className={cn(
                            "font-semibold text-ink",
                            isArabic && "font-naskh",
                          )}
                        >
                          {item.surahNumber}. {surahName(item.surahNumber)}
                          {" · "}
                          {t("downloads.ayahNumber", { ayah: item.ayahNumber })}
                        </p>
                        <p className="mt-1 text-sm text-muted">
                          {reciterLabel(item.reciterId, locale)}
                          {" · "}
                          {formatAudioBytes(item.byteLength)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingDelete({
                            kind: "ayah",
                            reciterId: item.reciterId,
                            surahNumber: item.surahNumber,
                            ayahNumber: item.ayahNumber,
                          })
                        }
                        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-emerald-deep hover:bg-sage/70"
                      >
                        {t("downloads.deleteAyah")}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      {pendingDelete ? (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-ink/35 p-4 sm:items-center"
          onClick={() => {
            if (!deleting) {
              setPendingDelete(null);
            }
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            className="w-full max-w-sm rounded-2xl border border-line bg-canvas p-5 shadow-panel"
            onClick={(event) => event.stopPropagation()}
          >
            <h2
              id={titleId}
              className={cn(
                "text-base font-semibold text-emerald-deep",
                isArabic && "font-naskh text-lg leading-relaxed",
              )}
            >
              {pendingDelete.kind === "all"
                ? t("downloads.confirmAllTitle")
                : pendingDelete.kind === "surah"
                  ? t("downloads.confirmSurahTitle")
                  : t("downloads.confirmAyahTitle")}
            </h2>
            <p
              id={descriptionId}
              className={cn(
                "mt-2 text-sm leading-relaxed text-muted",
                isArabic && "leading-loose",
              )}
            >
              {pendingDelete.kind === "all"
                ? t("downloads.confirmAllDescription")
                : pendingDelete.kind === "surah"
                  ? t("downloads.confirmSurahDescription")
                  : t("downloads.confirmAyahDescription")}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                ref={cancelRef}
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-line bg-surface px-3 text-sm font-medium text-ink hover:bg-sage/70 disabled:opacity-55"
              >
                {t("downloads.cancel")}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-red-700 px-3 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-55"
              >
                {deleting ? t("downloads.deleting") : t("downloads.confirm")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-4 shadow-card">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold text-emerald-deep">{value}</p>
    </div>
  );
}
