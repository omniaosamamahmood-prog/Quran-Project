"use client";

import { useState, useTransition, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { toggleFavorite } from "@/app/actions/favorites";
import { LoginPrompt } from "@/components/auth/LoginPrompt";
import { useFavoriteKeys } from "@/components/favorites/FavoriteKeysProvider";
import { HeartIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { isDeviceOffline } from "@/lib/pwa/offline";
import { favoriteKey } from "@/types/favorites";

type FavoriteToggleProps = {
  surahNumber: number;
  ayahNumber: number;
  initialFavorited?: boolean;
  returnPath: string;
  className?: string;
  variant?: "icon" | "button";
  onFavoritedChange?: (favorited: boolean) => void;
};

export function FavoriteToggle({
  surahNumber,
  ayahNumber,
  initialFavorited = false,
  returnPath,
  className,
  variant = "icon",
  onFavoritedChange,
}: FavoriteToggleProps) {
  const t = useTranslations("Favorites");
  const authT = useTranslations("Auth");
  const router = useRouter();
  const favoriteKeys = useFavoriteKeys();
  const key = favoriteKey(surahNumber, ayahNumber);
  const remoteFavorited = favoriteKeys
    ? favoriteKeys.keys.has(key)
    : initialFavorited;
  const [favorited, setFavorited] = useState(remoteFavorited);
  const [syncedInitial, setSyncedInitial] = useState(remoteFavorited);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (remoteFavorited !== syncedInitial) {
    setSyncedInitial(remoteFavorited);
    setFavorited(remoteFavorited);
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setError("");
    setNeedsLogin(false);

    if (isDeviceOffline()) {
      setError(t("errors.offline"));
      return;
    }

    startTransition(async () => {
      const previous = favorited;
      setFavorited(!previous);

      let result: Awaited<ReturnType<typeof toggleFavorite>>;
      try {
        result = await toggleFavorite(surahNumber, ayahNumber);
      } catch {
        setFavorited(previous);
        setError(
          isDeviceOffline() ? t("errors.offline") : t("errors.toggleFailed"),
        );
        return;
      }

      if (!result.ok) {
        setFavorited(previous);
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
          setError(t("errors.toggleFailed"));
        }
        return;
      }

      setFavorited(result.favorited);
      favoriteKeys?.setKey(key, result.favorited);
      onFavoritedChange?.(result.favorited);
      router.refresh();
    });
  }

  const label = favorited ? t("remove") : t("add");
  const pendingLabel = favorited ? t("removing") : t("adding");
  const prompt = needsLogin ? (
    <LoginPrompt returnPath={returnPath} message={authT("favoritePrompt")} />
  ) : error ? (
    <p role="alert" className="mt-1.5 max-w-[22rem] text-center text-xs leading-relaxed text-red-700">
      {error}
    </p>
  ) : null;

  if (variant === "button") {
    return (
      <span className={cn("inline-flex flex-col items-stretch", className)}>
        <button
          type="button"
          onClick={handleClick}
          disabled={isPending}
          aria-pressed={favorited}
          className={cn(
            "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl px-3 py-2",
            "text-sm font-semibold transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald/35 focus-visible:ring-offset-2",
            "disabled:cursor-not-allowed disabled:opacity-60",
            favorited
              ? "border border-emerald/25 bg-sage text-emerald-deep hover:bg-sage/80"
              : "bg-emerald text-white shadow-card hover:bg-emerald-deep",
          )}
        >
          <HeartIcon filled={favorited} className="h-4 w-4 shrink-0" />
          <span>{isPending ? pendingLabel : label}</span>
        </button>
        {prompt}
      </span>
    );
  }

  return (
    <span className={cn("inline-flex flex-col items-center", className)}>
      <button
        type="button"
        onClick={handleClick}
        disabled={isPending}
        aria-pressed={favorited}
        aria-label={label}
        title={label}
        className={cn(
          "inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors",
          "text-muted hover:bg-sage/70 hover:text-emerald",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald/35",
          "disabled:cursor-not-allowed disabled:opacity-55",
          favorited && "text-emerald",
        )}
      >
        <HeartIcon filled={favorited} className="h-3.5 w-3.5" />
      </button>
      {prompt}
    </span>
  );
}
