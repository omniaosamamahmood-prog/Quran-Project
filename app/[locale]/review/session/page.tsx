import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PracticeSession } from "@/components/memorization/PracticeSession";
import { Container } from "@/components/ui/Container";
import { LoginRequired } from "@/components/auth/LoginRequired";
import { getOptionalUser } from "@/lib/auth/get-user";
import { cn } from "@/lib/cn";
import { listDueAyahCards } from "@/lib/memorization/review-cards";
import { ensureReviewSession } from "@/lib/memorization/sessions";

export default async function ReviewSessionPage() {
  const user = await getOptionalUser();
  const t = await getTranslations("Review");
  if (!user) {
    const authT = await getTranslations("Auth");
    return (
      <LoginRequired
        nextPath="/review/session"
        title={t("session.title")}
        description={authT("reviewRequired")}
        guestNote={authT("guestCanRead")}
      />
    );
  }

  const memorizationT = await getTranslations("Memorization");
  const isArabic = (await getLocale()) === "ar";
  const cards = await listDueAyahCards();
  const sessionResult = await ensureReviewSession(cards.map((card) => card.key));
  const startIndex = sessionResult.ok ? (sessionResult.session?.current_index ?? 0) : 0;

  return (
    <main id="main" className="py-8 sm:py-12">
      <Container className="max-w-[40rem]">
        <header className="mb-6">
          <Link
            href="/review"
            className="text-sm font-medium text-muted transition-colors hover:text-emerald"
          >
            {t("session.backToDashboard")}
          </Link>
          <h1
            className={cn(
              "mt-3 text-emerald",
              isArabic
                ? "font-naskh text-[1.7rem] leading-[1.5]"
                : "font-display text-2xl tracking-tight sm:text-3xl",
            )}
          >
            {t("session.title")}
          </h1>
        </header>

        {cards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface/60 px-5 py-10 text-center">
            <p className="text-base font-medium text-ink">{t("session.completeTitle")}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              {t("session.completeDescription")}
            </p>
            <Link
              href="/review"
              className="mt-5 inline-flex rounded-xl bg-emerald px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-deep"
            >
              {t("session.backToDashboard")}
            </Link>
          </div>
        ) : (
          <PracticeSession
            mode="review"
            cards={cards}
            sessionId={sessionResult.ok ? (sessionResult.session?.id ?? null) : null}
            startIndex={Math.min(startIndex, Math.max(0, cards.length - 1))}
            schemaReady={sessionResult.ok ? sessionResult.schemaReady : false}
            exitHref="/review"
          />
        )}
        {cards.length > 0 && sessionResult.ok && !sessionResult.schemaReady ? (
          <p className="mt-4 text-center text-sm text-muted">{memorizationT("errors.schema")}</p>
        ) : null}
      </Container>
    </main>
  );
}
