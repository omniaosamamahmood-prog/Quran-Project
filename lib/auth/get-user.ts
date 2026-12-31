import { createClient } from "@/lib/supabase/server";

/** Signed-in user, or null for a guest. Does not redirect. */
export async function getOptionalUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}
