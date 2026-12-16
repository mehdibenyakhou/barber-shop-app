"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Marks the signed-in user's notifications read: one, or all when no id is given. RLS limits it to their own. */
export async function markReadAction(id?: string): Promise<void> {
  const parsed = z.guid().optional().safeParse(id);
  if (!parsed.success) return;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return;
  let query = supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  query = parsed.data ? query.eq("id", parsed.data) : query.eq("recipient_id", data.claims.sub);
  await query;
  revalidatePath("/", "layout");
}
