import { notFound } from "next/navigation";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PracticeSession } from "@/components/memorization/PracticeSession";
import { Container } from "@/components/ui/Container";
import { LoginRequired } from "@/components/auth/LoginRequired";
import { getOptionalUser } from "@/lib/auth/get-user";
import { cn } from "@/lib/cn";
import { ayahKey } from "@/lib/memorization/goal-progress";
import { ensurePracticeSession } from "@/lib/memorization/sessions";
import { listMemorizations, resolveMemorizationUnit } from "@/lib/memorization";
import type { AyahSessionCard } from "@/lib/memorization/review-cards";
import { getPageForAyah } from "@/lib/quran";

export default async function MemorizationPracticePage({
  params,
}: {
  params: Promise<{ locale: string; memorizationId: string }>;
}) {
  const { locale, memorizationId } = await params;
  setRequestLocale(locale);
  const user = await getOptionalUser();
  if (!user) {
    const t = await getTranslations("Memorization");
    const authT = await getTranslations("Auth");
    return (
      <LoginRequired
        nextPath={`/memorization/practice/${memorizationId}`}
        title={t("session.practiceTitle")}
        description={authT("memorizationRequired")}
        guestNote={authT("guestCanPractice")}
      />
    );
  }

  const id = Number(memorizationId);
  if (!Number.isInteger(id) || id < 1) {
    notFound();
  }

  const rows = await listMemorizations();
  const row = rows.find((item) => item.id === id);
  if (!row) {
    notFound();
  }

  const resolved = resolveMemorizationUnit(row);
  if (!resolved) {
    notFound();
  }

  const sessionResult = await ensurePracticeSession(row);
  const cards: AyahSessionCard[] = resolved.ayahs.map((ayah) => {
    const pageNumber = getPageForAyah(ayah.surahNumber, ayah.ayahNumber);
    return {
      key: ayahKey(ayah.surahNumber, ayah.ayahNumber),
      reviewId: null,
      memorizationId: row.id,
      unitType: row.unit_type,
      titleSurahName: ayah.surahName,
      surahNumber: ayah.surahNumber,
      ayahNumber: ayah.ayahNumber,
      text: ayah.text,
      bismillah: ayah.bismillah,
      mushafHref: pageNumber
        ? `/quran/page/${pageNumber}#ayah-${ayah.surahNumber}-${ayah.ayahNumber}`
        : `/quran/${ayah.surahNumber}#ayah-${ayah.ayahNumber}`,
    };
  });

  const t = await getTranslations("Memorization");
  const isArabic = (await getLocale()) === "ar";
  const startIndex = sessionResult.ok ? (sessionResult.session?.current_index ?? 0) : 0;

  return (
    <main id="main" className="py-8 sm:py-12">
      <Container className="max-w-[40rem]">
        <header className="mb-6">
          <Link
            href="/memorization"
            className="text-sm font-medium text-muted transition-colors hover:text-emerald"
          >
            {t("session.back")}
          </Link>
          <h1
            className={cn(
              "mt-3 text-emerald",
              isArabic
                ? "font-naskh text-[1.7rem] leading-[1.5]"
                : "font-display text-2xl tracking-tight sm:text-3xl",
            )}
          >
            {t("session.practiceTitle")}
          </h1>
        </header>

        <PracticeSession
          mode="practice"
          cards={cards}
          sessionId={sessionResult.ok ? (sessionResult.session?.id ?? null) : null}
          startIndex={startIndex}
          schemaReady={sessionResult.ok ? sessionResult.schemaReady : false}
          exitHref="/memorization"
        />
      </Container>
    </main>
  );
}
