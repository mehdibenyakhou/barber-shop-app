"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { syncGoogleCard } from "@/features/wallet/sync";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ locale: z.enum(["fr", "ar", "en"]), clientId: z.guid() });

/** Gives the reward of a full card (staff; the database checks the stamps). */
export async function redeemRewardAction(formData: FormData): Promise<void> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale, clientId } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("redeem_loyalty_reward", { p_client_id: clientId });
  if (!error) after(() => syncGoogleCard(clientId));
  redirect(`/${locale}/staff/clients/${clientId}?${error ? "error=reward" : "done=reward"}`);
}

/** In-app reminder to a client who stopped coming (staff; at most one a week). */
export async function remindAbsentAction(formData: FormData): Promise<void> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale, clientId } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("remind_absent_client", { p_client_id: clientId });
  redirect(`/${locale}/staff/clients/absent?${error ? "error=remind" : "done=reminded"}`);
}
