"use client";

import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  getContactProfile,
  submitContactMessage,
  type ContactProfile,
} from "@/app/actions/contact";
import { useQuranAudio } from "@/components/audio/AudioProvider";
import { MailIcon } from "@/components/ui/icons";
import { CONTACT_MESSAGE_TYPES, type ContactMessageType } from "@/lib/contact";
import { cn } from "@/lib/cn";

const fieldClassName = cn(
  "w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-[0.95rem] text-ink",
  "placeholder:text-muted/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]",
  "outline-none transition-[border-color,box-shadow]",
  "focus:border-emerald focus:ring-2 focus:ring-emerald/20",
  "disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted",
);

export function ContactUs() {
  const t = useTranslations("Contact");
  const locale = useLocale();
  const isArabic = locale === "ar";
  const { isPlayerVisible } = useQuranAudio();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<ContactProfile>({ signedIn: false });
  const [messageType, setMessageType] = useState<ContactMessageType>("general");
  const [senderName, setSenderName] = useState("");
  const [senderEmail, setSenderEmail] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    nameRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) {
        event.preventDefault();
        setOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused instanceof HTMLElement) {
        previouslyFocused.focus();
      }
    };
  }, [open, pending]);

  useEffect(() => {
    if (!sentNotice) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setSentNotice(false);
    }, 4000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [sentNotice]);

  async function openDialog() {
    setError(null);
    setSentNotice(false);
    setOpen(true);
    const nextProfile = await getContactProfile();
    setProfile(nextProfile);
    if (nextProfile.signedIn) {
      setSenderName(nextProfile.name);
      setSenderEmail(nextProfile.email ?? "");
    }
  }

  function resetForm(nextProfile: ContactProfile) {
    setMessageType("general");
    setMessage("");
    setHoneypot("");
    if (nextProfile.signedIn) {
      setSenderName(nextProfile.name);
      setSenderEmail(nextProfile.email ?? "");
    } else {
      setSenderName("");
      setSenderEmail("");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }

    setPending(true);
    setError(null);
    setSentNotice(false);

    try {
      const result = await submitContactMessage({
        senderName,
        senderEmail,
        messageType,
        message,
        honeypot,
      });

      if (!result.ok) {
        setError(t(`errors.${result.error}`));
        return;
      }

      resetForm(profile);
      setOpen(false);
      setSentNotice(true);
    } catch {
      setError(t("errors.failed"));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void openDialog()}
        className={cn(
          "fixed z-40 inline-flex min-h-10 items-center gap-1.5 rounded-full",
          "border border-emerald/20 bg-surface px-3 py-2 text-xs font-semibold text-emerald-deep shadow-card",
          "transition-colors hover:bg-sage/70",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald/35",
          "end-3 sm:end-5",
          isPlayerVisible
            ? "bottom-[calc(10.75rem+env(safe-area-inset-bottom))] lg:bottom-32"
            : "bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6",
        )}
      >
        <MailIcon className="h-4 w-4" />
        <span>{t("button")}</span>
      </button>

      {sentNotice ? (
        <p
          role="status"
          className={cn(
            "fixed z-40 max-w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-emerald/20 bg-surface px-3 py-2 text-xs font-medium leading-relaxed text-emerald-deep shadow-card",
            "end-3 sm:end-5",
            isArabic && "leading-loose",
            isPlayerVisible
              ? "bottom-[calc(13.5rem+env(safe-area-inset-bottom))] lg:bottom-[10.75rem]"
              : "bottom-[calc(8rem+env(safe-area-inset-bottom))] lg:bottom-[4.75rem]",
          )}
        >
          {t("success")}
        </p>
      ) : null}

      {open ? (
        <div
          className={cn(
            "fixed inset-0 z-[70] flex justify-center bg-ink/35",
            "items-end p-0 sm:items-center sm:p-4",
            "pt-[env(safe-area-inset-top)] sm:pt-4",
          )}
          onClick={() => {
            if (!pending) setOpen(false);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            className={cn(
              "flex w-full max-w-md flex-col overflow-hidden border border-line bg-surface shadow-panel",
              "max-h-[min(92dvh,40rem)] rounded-t-2xl sm:max-h-[min(40rem,calc(100dvh-2rem))] sm:rounded-2xl",
              "pb-[env(safe-area-inset-bottom)] sm:pb-0",
            )}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-3 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
              <div className="min-w-0">
                <h2
                  id={titleId}
                  className={cn(
                    "text-base font-semibold text-emerald-deep",
                    isArabic && "font-naskh text-lg leading-relaxed",
                  )}
                >
                  {t("title")}
                </h2>
                <p
                  id={descriptionId}
                  className={cn(
                    "mt-1 text-sm leading-relaxed text-muted",
                    isArabic && "leading-loose",
                  )}
                >
                  {t("description")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!pending) setOpen(false);
                }}
                aria-label={t("close")}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-lg leading-none text-emerald-deep hover:bg-sage/70"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(event) => void handleSubmit(event)}
            >
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-3 sm:px-5">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted">{t("typeLabel")}</span>
                  <select
                    value={messageType}
                    onChange={(event) =>
                      setMessageType(event.target.value as ContactMessageType)
                    }
                    disabled={pending}
                    className={fieldClassName}
                  >
                    {CONTACT_MESSAGE_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {t(`types.${type}`)}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-muted">{t("nameLabel")}</span>
                    <input
                      ref={nameRef}
                      value={senderName}
                      onChange={(event) => setSenderName(event.target.value)}
                      disabled={
                        pending ||
                        (profile.signedIn && profile.name.trim().length >= 2)
                      }
                      required
                      maxLength={80}
                      autoComplete="name"
                      className={fieldClassName}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-medium text-muted">
                      {t("emailLabel")}
                    </span>
                    <input
                      type="email"
                      value={senderEmail}
                      onChange={(event) => setSenderEmail(event.target.value)}
                      disabled={pending || profile.signedIn}
                      maxLength={254}
                      autoComplete="email"
                      className={fieldClassName}
                    />
                  </label>
                </div>

                {profile.signedIn ? (
                  <p className="text-xs leading-relaxed text-muted">{t("signedInNote")}</p>
                ) : null}

                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted">{t("messageLabel")}</span>
                  <textarea
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    disabled={pending}
                    required
                    minLength={10}
                    maxLength={2000}
                    rows={4}
                    className={cn(fieldClassName, "min-h-[6.5rem] resize-y")}
                  />
                </label>

                <div
                  aria-hidden="true"
                  className="absolute -left-[9999px] h-0 w-0 overflow-hidden"
                >
                  <label>
                    Company
                    <input
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(event) => setHoneypot(event.target.value)}
                    />
                  </label>
                </div>

                {error ? (
                  <p role="alert" className="text-sm leading-relaxed text-red-700">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className="shrink-0 border-t border-line bg-surface px-4 py-3 sm:px-5">
                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-deep disabled:opacity-60"
                >
                  {pending ? t("sending") : t("submit")}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
