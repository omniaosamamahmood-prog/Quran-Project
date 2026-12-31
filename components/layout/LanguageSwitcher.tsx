"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { GlobeIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("Navigation");

  const switchLanguage = () => {
    router.replace(pathname, {
      locale: locale === "ar" ? "en" : "ar",
    });
  };

  return (
    <button
      type="button"
      onClick={switchLanguage}
      aria-label={t("languageSwitchAria")}
      className={cn(
        "inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-full border border-line bg-surface px-2.5 text-sm font-medium text-ink transition-colors hover:border-emerald/30 hover:bg-sage sm:gap-1.5 sm:px-3",
        className,
      )}
    >
      <GlobeIcon className="h-[1.0625rem] w-[1.0625rem] text-emerald" />
      <span className="text-xs font-semibold tracking-wide sm:hidden">
        {t("languageSwitchShort")}
      </span>
      <span
        className={cn(
          "hidden sm:inline",
          locale === "en" && "font-arabic",
        )}
      >
        {t("languageSwitchLabel")}
      </span>
    </button>
  );
}
