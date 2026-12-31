"use server";

import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import {
  accountDisplayName,
  resolveContactMessage,
  type ContactInput,
} from "@/lib/contact";
import {
  consumeContactRateLimit,
  contactRateLimitKey,
} from "@/lib/contact-rate-limit";

export type ContactProfile =
  | { signedIn: false }
  | { signedIn: true; name: string; email: string | null };

export type ContactActionResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "invalid"
        | "name"
        | "email"
        | "type"
        | "message"
        | "spam"
        | "rate"
        | "schema"
        | "failed";
    };

function clientIp(headerStore: Headers) {
  const forwarded = headerStore.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return headerStore.get("x-real-ip")?.trim() || "unknown";
}

export async function getContactProfile(): Promise<ContactProfile> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { signedIn: false };
  }

  return {
    signedIn: true,
    name: accountDisplayName(user),
    email: user.email ?? null,
  };
}

export async function submitContactMessage(
  input: ContactInput,
): Promise<ContactActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const resolved = resolveContactMessage(input, user);
  if (!resolved.ok) {
    return resolved;
  }

  const headerStore = await headers();
  const allowed = consumeContactRateLimit(
    contactRateLimitKey(clientIp(headerStore), user?.id ?? null),
  );
  if (!allowed) {
    return { ok: false, error: "rate" };
  }

  const { error } = await supabase.from("contact_messages").insert({
    user_id: resolved.data.userId,
    sender_name: resolved.data.senderName,
    sender_email: resolved.data.senderEmail,
    message_type: resolved.data.messageType,
    message: resolved.data.message,
    status: "new",
  });

  if (error) {
    if (
      error.code === "42P01" ||
      error.code === "PGRST205" ||
      /contact_messages/i.test(error.message)
    ) {
      return { ok: false, error: "schema" };
    }
    return { ok: false, error: "failed" };
  }

  return { ok: true };
}
