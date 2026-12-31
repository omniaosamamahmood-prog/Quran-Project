export const CONTACT_MESSAGE_TYPES = [
  "problem",
  "suggestion",
  "general",
] as const;

export type ContactMessageType = (typeof CONTACT_MESSAGE_TYPES)[number];

export const CONTACT_NAME_MIN = 2;
export const CONTACT_NAME_MAX = 80;
export const CONTACT_EMAIL_MAX = 254;
export const CONTACT_MESSAGE_MIN = 10;
export const CONTACT_MESSAGE_MAX = 2000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ContactAccount = {
  id: string;
  email?: string | null;
  user_metadata?: { full_name?: unknown };
};

export type ContactInput = {
  senderName: string;
  senderEmail: string;
  messageType: string;
  message: string;
  userId?: string | null;
  honeypot?: string;
};

export type ResolvedContactMessage = {
  userId: string | null;
  senderName: string;
  senderEmail: string | null;
  messageType: ContactMessageType;
  message: string;
};

export type ContactValidationError =
  | "invalid"
  | "name"
  | "email"
  | "type"
  | "message"
  | "spam";

function trimToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function isContactMessageType(
  value: string,
): value is ContactMessageType {
  return CONTACT_MESSAGE_TYPES.includes(value as ContactMessageType);
}

export function isValidContactEmail(value: string): boolean {
  return (
    value.length >= 5 &&
    value.length <= CONTACT_EMAIL_MAX &&
    EMAIL_PATTERN.test(value)
  );
}

export function accountDisplayName(user: ContactAccount): string {
  const fullName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name.trim()
      : "";
  if (fullName) {
    return fullName.slice(0, CONTACT_NAME_MAX);
  }
  const emailName = user.email?.split("@")[0]?.trim() ?? "";
  return emailName.slice(0, CONTACT_NAME_MAX);
}

export function resolveContactMessage(
  input: ContactInput,
  user: ContactAccount | null,
):
  | { ok: true; data: ResolvedContactMessage }
  | { ok: false; error: ContactValidationError } {
  if (typeof input.honeypot === "string" && input.honeypot.trim()) {
    return { ok: false, error: "spam" };
  }

  if (!isContactMessageType(input.messageType)) {
    return { ok: false, error: "type" };
  }

  const message = input.message.trim();
  if (
    message.length < CONTACT_MESSAGE_MIN ||
    message.length > CONTACT_MESSAGE_MAX
  ) {
    return { ok: false, error: "message" };
  }

  if (user) {
    const senderName = accountDisplayName(user) || input.senderName.trim();
    if (
      senderName.length < CONTACT_NAME_MIN ||
      senderName.length > CONTACT_NAME_MAX
    ) {
      return { ok: false, error: "name" };
    }

    const accountEmail = trimToNull(user.email ?? "");
    if (accountEmail && !isValidContactEmail(accountEmail)) {
      return { ok: false, error: "email" };
    }

    return {
      ok: true,
      data: {
        userId: user.id,
        senderName,
        senderEmail: accountEmail,
        messageType: input.messageType,
        message,
      },
    };
  }

  const senderName = input.senderName.trim();
  if (
    senderName.length < CONTACT_NAME_MIN ||
    senderName.length > CONTACT_NAME_MAX
  ) {
    return { ok: false, error: "name" };
  }

  const senderEmail = trimToNull(input.senderEmail);
  if (senderEmail && !isValidContactEmail(senderEmail)) {
    return { ok: false, error: "email" };
  }

  return {
    ok: true,
    data: {
      userId: null,
      senderName,
      senderEmail,
      messageType: input.messageType,
      message,
    },
  };
}
