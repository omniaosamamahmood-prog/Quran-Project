"use client";

import { useState, useTransition, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { saveReadingProgress } from "@/app/actions/reading-progress";
import { LoginPrompt } from "@/components/auth/LoginPrompt";
import { BookmarkIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { isDeviceOffline } from "@/lib/pwa/offline";

type SaveReadingPositionProps = {
  surahNumber: number;
  ayahNumber: number;
  pageNumber: number;
  returnPath: string;
  className?: string;
  onSaved?: () => void;
};

export function SaveReadingPosition({
  surahNumber,
  ayahNumber,
  pageNumber,
  returnPath,
  className,
  onSaved,
}: SaveReadingPositionProps) {
  const t = useTranslations("ReadingProgress");
  const authT = useTranslations("Auth");
  const router = useRouter();
  const [savedFlash, setSavedFlash] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setError("");
    setNeedsLogin(false);
    setSavedFlash(false);

    if (isDeviceOffline()) {
      setError(t("errors.offline"));
      return;
    }

    startTransition(async () => {
      let result: Awaited<ReturnType<typeof saveReadingProgress>>;
      try {
        result = await saveReadingProgress(surahNumber, ayahNumber, pageNumber);
      } catch {
        setError(
          isDeviceOffline() ? t("errors.offline") : t("errors.saveFailed"),
        );
        return;
      }

      if (!result.ok) {
        if (isDeviceOffline()) {
          setError(t("errors.offline"));
          return;
        }
        if (result.error === "auth_required") {
          setNeedsLogin(true);
          return;
        }
        if (result.error === "permission") {
          setError(t("errors.permission"));
        } else if (result.error === "profile_required") {
          setError(t("errors.profileRequired"));
        } else {
          setError(t("errors.saveFailed"));
        }
        return;
      }

      setSavedFlash(true);
      onSaved?.();
      router.refresh();
    });
  }

  return (
    <span className={cn("inline-flex flex-col items-stretch", className)}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        className={cn(
          "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3 py-2",
          "border border-emerald/20 bg-surface text-sm font-semibold text-emerald-deep",
          "shadow-card transition-colors hover:bg-sage/70",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald/35 focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-60",
          savedFlash && "border-emerald/35 bg-sage text-emerald-deep",
        )}
      >
        <BookmarkIcon className="h-4 w-4 shrink-0" />
        <span>{isPending ? t("saving") : t("save")}</span>
      </button>
      {savedFlash && !error && !needsLogin ? (
        <p
          role="status"
          className="mt-1.5 text-center text-xs font-medium text-emerald"
        >
          {t("saved")}
        </p>
      ) : null}
      {needsLogin ? (
        <LoginPrompt returnPath={returnPath} message={authT("readingPrompt")} />
      ) : error ? (
        <p role="alert" className="mt-1.5 max-w-[22rem] text-center text-xs leading-relaxed text-red-700">
          {error}
        </p>
      ) : null}
    </span>
  );
}
