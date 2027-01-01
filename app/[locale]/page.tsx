import { ContactUs } from "@/components/contact/ContactUs";
import { ContinueListening } from "@/components/home/ContinueListening";
import { ContinueReading } from "@/components/home/ContinueReading";
import { DailyAyah } from "@/components/home/DailyAyah";
import { Hero } from "@/components/home/Hero";
import { HomeFavorites } from "@/components/home/HomeFavorites";
import { HomeGuestProgress } from "@/components/home/HomeGuestProgress";
import { HomeSurahSearch } from "@/components/home/HomeSurahSearch";
import { HomeWeakAyahs } from "@/components/home/HomeWeakAyahs";
import { MemorizationProgress } from "@/components/home/MemorizationProgress";
import { OfflineListeningStatus } from "@/components/home/OfflineListeningStatus";
import { QuickActions } from "@/components/home/QuickActions";
import { TimeAwareAdhkar } from "@/components/home/TimeAwareAdhkar";
import { TodaysReviews } from "@/components/home/TodaysReviews";
import { WeeklyActivity } from "@/components/home/WeeklyActivity";
import { Container } from "@/components/ui/Container";
import { getSurahSummaries } from "@/lib/quran";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  let isAuthenticated = false;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(user);
  } catch {
    isAuthenticated = false;
  }

  const surahs = getSurahSummaries();

  return (
    // The supplied parchment artwork backs everything below the hero; the hero
    // paints its own photograph over this layer.
    <main
      id="main"
      className="bg-[url(/images/quranbackground.png)] bg-cover bg-center bg-no-repeat bg-scroll lg:bg-fixed"
    >
      <Hero />

      {/* Pulled up so the action row layers over the hero panel */}
      <Container className="relative z-10 -mt-14 pb-10 sm:-mt-20 sm:pb-14">
        <QuickActions />

        <div className="mt-4 flex flex-col gap-4 sm:mt-5 sm:gap-5">
          <HomeSurahSearch surahs={surahs} />

          <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
            <ContinueReading isAuthenticated={isAuthenticated} />
            <ContinueListening surahs={surahs} />
          </div>

          <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
            <DailyAyah />
            <TimeAwareAdhkar />
          </div>

          <OfflineListeningStatus />

          {isAuthenticated ? (
            <>
              <HomeFavorites isAuthenticated={isAuthenticated} />
              <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
                <TodaysReviews isAuthenticated={isAuthenticated} />
                <MemorizationProgress isAuthenticated={isAuthenticated} />
              </div>
              <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-2">
                <WeeklyActivity isAuthenticated={isAuthenticated} />
                <HomeWeakAyahs isAuthenticated={isAuthenticated} />
              </div>
            </>
          ) : (
            <HomeGuestProgress />
          )}
        </div>
      </Container>
      <ContactUs />
    </main>
  );
}
