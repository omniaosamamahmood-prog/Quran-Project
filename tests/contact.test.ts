import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  resolveContactMessage,
  type ContactAccount,
} from "../lib/contact.ts";
import {
  consumeContactRateLimit,
  resetContactRateLimit,
} from "../lib/contact-rate-limit.ts";

function read(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const signedInUser: ContactAccount = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "amina@example.com",
  user_metadata: { full_name: "أمينة أسامة" },
};

describe("contact message validation", () => {
  it("accepts a guest message without an email", () => {
    const result = resolveContactMessage(
      {
        senderName: "سارة",
        senderEmail: "",
        messageType: "suggestion",
        message: "أقترح إضافة تذكير يومي لطيف.",
        userId: "spoofed-user",
      },
      null,
    );

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.userId, null);
      assert.equal(result.data.senderEmail, null);
      assert.equal(result.data.senderName, "سارة");
    }
  });

  it("rejects empty names and short messages", () => {
    assert.equal(
      resolveContactMessage(
        {
          senderName: " ",
          senderEmail: "",
          messageType: "general",
          message: "رسالة طويلة بما يكفي للاختبار.",
        },
        null,
      ).ok,
      false,
    );
    assert.equal(
      resolveContactMessage(
        {
          senderName: "سارة",
          senderEmail: "",
          messageType: "general",
          message: "قصير",
        },
        null,
      ).ok,
      false,
    );
  });

  it("uses the signed-in account and ignores a spoofed user id", () => {
    const result = resolveContactMessage(
      {
        senderName: "اسم مزور",
        senderEmail: "attacker@example.com",
        messageType: "problem",
        message: "هناك مشكلة في صفحة الاستماع.",
        userId: "22222222-2222-2222-2222-222222222222",
      },
      signedInUser,
    );

    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.data.userId, signedInUser.id);
      assert.equal(result.data.senderName, "أمينة أسامة");
      assert.equal(result.data.senderEmail, "amina@example.com");
    }
  });

  it("rejects honeypot spam", () => {
    const result = resolveContactMessage(
      {
        senderName: "سارة",
        senderEmail: "",
        messageType: "general",
        message: "رسالة عامة واضحة بما يكفي.",
        honeypot: "https://spam.example",
      },
      null,
    );
    assert.deepEqual(result, { ok: false, error: "spam" });
  });
});

describe("contact rate limit", () => {
  it("blocks a second send that arrives too quickly", () => {
    resetContactRateLimit();
    assert.equal(consumeContactRateLimit("guest:1", 1_000), true);
    assert.equal(consumeContactRateLimit("guest:1", 2_000), false);
    resetContactRateLimit();
  });
});

describe("contact security and UI", () => {
  it("keeps inserts on the server and never trusts a client user id", () => {
    const action = read("app/actions/contact.ts");
    const form = read("components/contact/ContactUs.tsx");
    const layout = read("app/[locale]/layout.tsx");
    const home = read("app/[locale]/page.tsx");

    assert.equal(action.includes("auth.getUser()"), true);
    assert.equal(action.includes("resolveContactMessage(input, user)"), true);
    assert.equal(action.includes("input.userId"), false);
    assert.equal(form.includes("@/lib/supabase/client"), false);
    assert.equal(form.includes("submitContactMessage"), true);
    assert.match(
      form,
      /if \(!result\.ok\) \{[\s\S]*return;[\s\S]*resetForm\(profile\);[\s\S]*setOpen\(false\);[\s\S]*setSentNotice\(true\);/,
    );
    assert.equal(layout.includes("ContactUs"), false);
    assert.equal(home.includes("ContactUs"), true);
  });

  it("lets guests and signed-in users insert, and blocks reading or changing messages", () => {
    const sql = read("supabase/migrations/20261231_contact_messages.sql");

    assert.match(sql, /create table if not exists public\.contact_messages/);
    assert.match(sql, /enable row level security/);
    assert.match(sql, /grant insert on table public\.contact_messages to anon, authenticated/);
    assert.match(sql, /for insert\s+to anon/);
    assert.match(sql, /user_id is null/);
    assert.match(sql, /user_id = auth\.uid\(\)/);
    assert.doesNotMatch(sql, /for select/i);
    assert.doesNotMatch(sql, /for update/i);
    assert.doesNotMatch(sql, /for delete/i);
    assert.doesNotMatch(sql, /service_role/);
    assert.doesNotMatch(sql, /drop table public/i);
  });

  it("keeps Arabic and English contact copy aligned", () => {
    const ar = JSON.parse(read("messages/ar.json")) as {
      Contact: { button: string; success: string };
    };
    const en = JSON.parse(read("messages/en.json")) as {
      Contact: { button: string; success: string };
    };

    assert.equal(ar.Contact.button, "تواصل معنا");
    assert.equal(
      ar.Contact.success,
      "تم إرسال رسالتك بنجاح، شكرًا لتواصلك معنا",
    );
    assert.equal(en.Contact.button, "Contact us");
    assert.match(en.Contact.success, /successfully/i);
  });
});
