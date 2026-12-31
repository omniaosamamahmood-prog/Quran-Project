"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { toLoginNextPath } from "@/lib/auth/safe-next";

type LoginPromptProps = {
  /** App path without locale; may include a hash. */
  returnPath: string;
  message: string;
};

export function LoginPrompt({ returnPath, message }: LoginPromptProps) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const loginHref = {
    pathname: "/login" as const,
    query: { next: toLoginNextPath(locale, returnPath) },
  };

  return (
    <div
      role="status"
      className="mt-1.5 max-w-[22rem] rounded-xl border border-emerald/15 bg-sage/60 px-3 py-2 text-center"
    >
      <p className="text-xs leading-relaxed text-emerald-deep">{message}</p>
      <Link
        href={loginHref}
        className="mt-2 inline-flex min-h-9 items-center justify-center rounded-lg bg-emerald px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-deep"
      >
        {t("signIn")}
      </Link>
    </div>
  );
}
