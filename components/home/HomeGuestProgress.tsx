import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { UserIcon } from "@/components/ui/icons";
import { toLoginNextPath } from "@/lib/auth/safe-next";
import { cn } from "@/lib/cn";

export async function HomeGuestProgress() {
  const t = await getTranslations("Home.guestProgress");
  const locale = await getLocale();
  const isArabic = locale === "ar";

  return (
    <section className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sage text-emerald">
          <UserIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            className={cn(
              "font-semibold text-ink",
              isArabic ? "font-naskh text-[1.0625rem]" : "text-[0.9375rem]",
            )}
          >
            {t("title")}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {t("description")}
          </p>
        </div>
      </div>
      <Link
        href={{
          pathname: "/login",
          query: { next: toLoginNextPath(locale, "/") },
        }}
        className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-emerald px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-deep"
      >
        {t("action")}
      </Link>
    </section>
  );
}
