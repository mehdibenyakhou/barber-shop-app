import "server-only";
import { createClient } from "@/lib/supabase/server";

/** The number a client account still has to confirm, or null. */
export async function phoneToConfirm(profileId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("role, phone, phone_confirmed_at")
    .eq("id", profileId)
    .maybeSingle();
  if (error) throw error;
  return data?.role === "client" && !data.phone_confirmed_at ? data.phone : null;
}
