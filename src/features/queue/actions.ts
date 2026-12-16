"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { normalizePhone } from "@/lib/auth/identifier";
import { createClient } from "@/lib/supabase/server";

const locale = z.enum(["fr", "ar", "en"]);
const queuePath = (l: string, param: string) => `/${l}/staff/queue?${param}`;

const addSchema = z.object({
  locale,
  serviceId: z.guid(),
  clientName: z.string().trim().min(1).max(120),
  clientPhone: z.string().trim().max(30).optional(),
  barberId: z.union([z.guid(), z.literal("any")]),
});

/** Puts a walk-in at the end of the queue. The database checks that the user is staff. */
export async function addWalkInAction(formData: FormData): Promise<void> {
  const parsed = addSchema.safeParse(Object.fromEntries(formData));
  const l = locale.catch("fr").parse(formData.get("locale"));
  if (!parsed.success) redirect(queuePath(l, "error=form"));
  const { serviceId, clientName, clientPhone, barberId } = parsed.data;
  const phone = clientPhone ? normalizePhone(clientPhone) : null;
  if (clientPhone && !phone) redirect(queuePath(l, "error=phone"));

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_walk_in", {
    p_service_id: serviceId,
    p_client_name: clientName,
    // null = no phone / any barber (generated types cannot express a nullable SQL argument).
    p_client_phone: phone as string,
    p_barber_id: (barberId === "any" ? null : barberId) as string,
  });
  redirect(queuePath(l, error ? "error=unexpected" : "done=added"));
}

const startSchema = z.object({ locale, id: z.guid(), barberId: z.union([z.guid(), z.literal("any")]) });

/** Starts a walk-in now: it becomes a visit in the schedule. */
export async function startWalkInAction(formData: FormData): Promise<void> {
  const parsed = startSchema.safeParse(Object.fromEntries(formData));
  const l = locale.catch("fr").parse(formData.get("locale"));
  if (!parsed.success) redirect(queuePath(l, "error=form"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("start_walk_in", {
    p_walk_in_id: parsed.data.id,
    p_barber_id: (parsed.data.barberId === "any" ? null : parsed.data.barberId) as string,
  });
  if (error) redirect(queuePath(l, error.code === "23P01" ? "error=taken" : "error=unexpected"));
  redirect(queuePath(l, "done=started"));
}

const removeSchema = z.object({ locale, id: z.guid() });

/** The client left without being served. */
export async function removeWalkInAction(formData: FormData): Promise<void> {
  const parsed = removeSchema.safeParse(Object.fromEntries(formData));
  const l = locale.catch("fr").parse(formData.get("locale"));
  if (!parsed.success) redirect(queuePath(l, "error=form"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_walk_in", { p_walk_in_id: parsed.data.id });
  redirect(queuePath(l, error ? "error=unexpected" : "done=removed"));
}
