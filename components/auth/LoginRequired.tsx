import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/ui/Container";
import { toLoginNextPath } from "@/lib/auth/safe-next";
import { cn } from "@/lib/cn";

type LoginRequiredProps = {
  /** App path without locale, e.g. "/favorites". */
  nextPath: string;
  title: string;
  description: string;
  guestNote?: string;
};

export async function LoginRequired({
  nextPath,
  title,
  description,
  guestNote,
}: LoginRequiredProps) {
  const t = await getTranslations("Auth");
  const locale = await getLocale();
  const isArabic = locale === "ar";
  const loginHref = {
    pathname: "/login" as const,
    query: { next: toLoginNextPath(locale, nextPath) },
  };

  return (
    <main id="main" className="py-8 sm:py-12">
      <Container className="max-w-[36rem]">
        <section className="rounded-2xl border border-line bg-surface px-5 py-8 text-center shadow-card sm:px-8">
          <h1
            className={cn(
              "text-emerald",
              isArabic
                ? "font-naskh text-[1.7rem] leading-[1.5]"
                : "font-display text-2xl tracking-tight",
            )}
          >
            {title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
            {description}
          </p>
          {guestNote ? (
            <p className="mt-3 text-sm leading-relaxed text-muted">{guestNote}</p>
          ) : null}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={loginHref}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-deep"
            >
              {t("signIn")}
            </Link>
            <Link
              href="/quran"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald/20 bg-surface px-5 text-sm font-semibold text-emerald-deep transition-colors hover:bg-sage/70"
            >
              {t("continueReading")}
            </Link>
          </div>
        </section>
      </Container>
    </main>
  );
}
