"use client";

import { useState, useTransition, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import {
  addAyahToMemorization,
  addPageToMemorization,
  addRangeToMemorization,
} from "@/app/actions/memorization";
import { LoginPrompt } from "@/components/auth/LoginPrompt";
import { MemorizeIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { isDeviceOffline } from "@/lib/pwa/offline";
import type { MemorizationUnitType } from "@/types/memorization";

type UnitPayload =
  | {
      unitType: "ayah";
      surahNumber: number;
      startAyahNumber: number;
      endAyahNumber: number;
      pageNumber?: null;
    }
  | {
      unitType: "range";
      surahNumber: number;
      startAyahNumber: number;
      endAyahNumber: number;
      pageNumber?: null;
    }
  | {
      unitType: "page";
      pageNumber: number;
      surahNumber: number;
      startAyahNumber: number;
      endAyahNumber: number;
    };

async function addMemorizationUnit(payload: UnitPayload) {
  if (payload.unitType === "page") {
    return addPageToMemorization(payload.pageNumber);
  }
  if (payload.unitType === "range") {
    return addRangeToMemorization(
      payload.surahNumber,
      payload.startAyahNumber,
      payload.endAyahNumber,
    );
  }
  return addAyahToMemorization(payload.surahNumber, payload.startAyahNumber);
}

type MemorizeUnitButtonProps = {
  label: string;
  pendingLabel: string;
  payload: UnitPayload;
  alreadyAdded: boolean;
  returnPath: string;
  className?: string;
  onAdded?: () => void;
};

export function MemorizeUnitButton({
  label,
  pendingLabel,
  payload,
  alreadyAdded,
  returnPath,
  className,
  onAdded,
}: MemorizeUnitButtonProps) {
  const t = useTranslations("Memorization");
  const authT = useTranslations("Auth");
  const router = useRouter();
  const [added, setAdded] = useState(alreadyAdded);
  const [synced, setSynced] = useState(alreadyAdded);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (alreadyAdded !== synced) {
    setSynced(alreadyAdded);
    setAdded(alreadyAdded);
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setError("");
    setNeedsLogin(false);

    if (added) {
      return;
    }

    if (isDeviceOffline()) {
      setError(t("errors.offline"));
      return;
    }

    startTransition(async () => {
      let result: Awaited<ReturnType<typeof addMemorizationUnit>>;
      try {
        result = await addMemorizationUnit(payload);
      } catch {
        setError(isDeviceOffline() ? t("errors.offline") : t("errors.addFailed"));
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
        } else if (result.error === "cross_surah") {
          setError(t("errors.crossSurah"));
        } else {
          setError(t("errors.addFailed"));
        }
        return;
      }

      setAdded(true);
      onAdded?.();
      router.refresh();
    });
  }

  return (
    <span className={cn("inline-flex flex-col items-stretch", className)}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending || added}
        aria-pressed={added}
        className={cn(
          "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3 py-2",
          "text-sm font-semibold transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald/35 focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed",
          added
            ? "border border-emerald/25 bg-sage/80 text-emerald-deep opacity-90"
            : "border border-emerald/20 bg-surface text-emerald-deep shadow-card hover:bg-sage/70 disabled:opacity-60",
        )}
      >
        <MemorizeIcon className="h-4 w-4 shrink-0" />
        <span>{isPending ? pendingLabel : added ? t("alreadyAdded") : label}</span>
      </button>
      {needsLogin ? (
        <LoginPrompt returnPath={returnPath} message={authT("memorizePrompt")} />
      ) : error ? (
        <p role="alert" className="mt-1.5 max-w-[22rem] text-center text-xs leading-relaxed text-red-700">
          {error}
        </p>
      ) : null}
    </span>
  );
}

export type { UnitPayload, MemorizationUnitType };
