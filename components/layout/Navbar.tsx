"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { BrandMark } from "@/components/ui/BrandMark";
import { Container } from "@/components/ui/Container";
import { LogoutIcon, UserIcon } from "@/components/ui/icons";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import {
  InstallInstructionsDialog,
  InstallMobileBar,
  InstallNavbarButton,
} from "@/components/pwa/InstallAppButton";
import { toLoginNextPath } from "@/lib/auth/safe-next";
import { cn } from "@/lib/cn";
import { NAV_ITEMS, isNavActive } from "@/lib/nav";
import { supabase } from "@/lib/supabase/client";

export type NavbarUser = {
  fullName: string | null;
  email: string | null;
} | null;

function accountUser(
  user: {
    email?: string | null;
    user_metadata?: { full_name?: unknown };
  } | null,
): NavbarUser {
  if (!user) return null;
  return {
    fullName:
      typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : null,
    email: user.email ?? null,
  };
}

export default function Navbar() {
  const t = useTranslations("Navigation");
  const tBrand = useTranslations("Brand");
  const pathname = usePathname();
  const router = useRouter();
  const locale = useLocale();
  const isArabic = locale === "ar";
  const [user, setUser] = useState<NavbarUser>(null);

  useEffect(() => {
    let active = true;

    void supabase.auth.getUser().then(({ data }) => {
      if (active) setUser(accountUser(data.user));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(accountUser(session?.user ?? null));
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const displayName = user?.fullName?.trim() || user?.email || null;

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  }

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-line bg-surface/92 backdrop-blur-md">
      <Container className="flex h-[4.25rem] items-center gap-2 sm:gap-3 lg:gap-4">
        <Link
          href="/"
          className="flex min-w-0 shrink items-center gap-2 sm:gap-3"
        >
          <BrandMark />
          <span className="flex min-w-0 flex-col leading-tight">
            <span
              className={cn(
                "whitespace-nowrap font-semibold text-ink",
                isArabic
                  ? "font-naskh text-[1.05rem] sm:text-[1.125rem]"
                  : "text-[0.875rem] tracking-tight sm:text-[0.9375rem]",
              )}
            >
              {tBrand("name")}
            </span>
            <span className="hidden truncate text-[0.6875rem] tracking-wide text-muted sm:block">
              {tBrand("secondary")}
            </span>
          </span>
        </Link>

        <nav
          aria-label={t("primary")}
          className="hidden h-full min-w-0 flex-1 items-stretch justify-center lg:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active = isNavActive(pathname, item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center px-2.5 text-sm whitespace-nowrap transition-colors xl:px-4",
                  active
                    ? "font-semibold text-emerald"
                    : "text-muted hover:text-ink",
                )}
              >
                {t(item.key)}
                {active ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-2.5 bottom-0 h-[2.5px] rounded-full bg-emerald xl:inset-x-4"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="ms-auto flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
          <InstallNavbarButton />
          <LanguageSwitcher />

          {user ? (
            <div className="flex min-w-0 items-center gap-2">
              {displayName ? (
                <p
                  className="hidden max-w-[9rem] truncate text-sm text-muted xl:block"
                  title={displayName}
                >
                  {displayName}
                </p>
              ) : null}
              <button
                type="button"
                onClick={handleLogout}
                aria-label={t("logout")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald text-sm font-medium text-white transition-colors hover:bg-emerald-deep sm:w-auto sm:px-3.5"
              >
                <LogoutIcon className="h-[1.125rem] w-[1.125rem] rtl:rotate-180 sm:hidden" />
                <span className="hidden sm:inline">{t("logout")}</span>
              </button>
            </div>
          ) : (
            <Link
              href={{
                pathname: "/login",
                query: { next: toLoginNextPath(locale, pathname) },
              }}
              aria-label={t("account")}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald text-white transition-colors hover:bg-emerald-deep"
            >
              <UserIcon className="h-[1.125rem] w-[1.125rem]" />
            </Link>
          )}
        </div>
      </Container>
      <InstallMobileBar />
    </header>
    <InstallInstructionsDialog />
    </>
  );
}
