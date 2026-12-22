"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { getCurrentProfile, getShop } from "@/lib/auth/session";
import { syncGoogleCard } from "@/features/wallet/sync";
import { createClient } from "@/lib/supabase/server";
import { parseCheckoutForm } from "./form";

const back = z.string().regex(/^\/(fr|ar|en)\/staff(\?[\w=&%-]*)?$/);
const locale = z.enum(["fr", "ar", "en"]);

/** Checkout from the "Encaisser" page; on success, back to the schedule. */
export async function checkoutAction(formData: FormData): Promise<void> {
  const profile = await getCurrentProfile();
  const l = locale.safeParse(formData.get("locale"));
  const url = back.safeParse(formData.get("back"));
  const id = z.guid().safeParse(formData.get("appointmentId"));
  if (!profile || !l.success || !url.success || !id.success) redirect("/");
  const retry = (error: string): never => redirect(`/${l.data}/staff/checkout/${id.data}?error=${error}&back=${encodeURIComponent(url.data)}`);

  const shop = await getShop(profile.shopId);
  const parsed = parseCheckoutForm(formData, shop.currency);
  const input = parsed.ok ? parsed.value : retry(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.rpc("checkout_visit", {
    p_appointment_id: input.appointmentId,
    p_method: input.method,
    p_service_amount: input.serviceAmount,
    p_tip_amount: input.tipAmount,
    p_items: input.items,
  });
  if (error) {
    retry(error.code === "23514" ? "stock" : error.code === "23505" ? "paid" : error.code === "22023" ? "closed" : "unexpected");
  }
  // The payment added a stamp: show it on the client's Google Wallet card too.
  after(async () => {
    const { data: visit } = await supabase.from("appointments").select("client_id").eq("id", input.appointmentId).maybeSingle();
    if (visit) await syncGoogleCard(visit.client_id);
  });
  redirect(`${url.data}${url.data.includes("?") ? "&" : "?"}done=paid`);
}
