"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { normalizePhone } from "@/lib/auth/identifier";
import { createClient } from "@/lib/supabase/server";

const locale = z.enum(["fr", "ar", "en"]);
const back = z.string().regex(/^\/(fr|ar|en)\/staff(\/new)?(\?[\w=&%-]*)?$/);

function withParam(url: string, key: string, value: string) {
  return `${url}${url.includes("?") ? "&" : "?"}${key}=${value}`;
}

const statusSchema = z.object({
  back,
  id: z.guid(),
  status: z.enum(["booked", "done", "no_show", "cancelled"]),
});

/** Done / no-show / undo, or cancel, from the schedule. The database checks who may do it. */
export async function setStatusAction(formData: FormData): Promise<void> {
  const parsed = statusSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { back: url, id, status } = parsed.data;
  const supabase = await createClient();
  const { error } =
    status === "cancelled"
      ? await supabase.rpc("cancel_appointment", { p_appointment_id: id })
      : await supabase.rpc("set_appointment_status", { p_appointment_id: id, p_status: status });
  redirect(withParam(url, error ? "error" : "done", error ? "status" : "updated"));
}

const staffBookSchema = z.object({
  locale,
  back,
  serviceId: z.guid(),
  barberId: z.guid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startsAt: z.iso.datetime(),
  clientName: z.string().trim().min(1).max(120),
  clientPhone: z.string().trim().max(30).optional(),
});

/** A barber or the owner books for a client by phone (new or existing client). */
export async function staffBookAction(formData: FormData): Promise<void> {
  const parsed = staffBookSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const url = String(formData.get("back") ?? "");
    redirect(back.safeParse(url).success ? withParam(url, "error", "form") : "/");
  }
  const { locale, back: url, serviceId, barberId, day, startsAt, clientName, clientPhone } = parsed.data;
  const phone = clientPhone ? normalizePhone(clientPhone) : null;
  if (clientPhone && !phone) redirect(withParam(url, "error", "form"));

  const supabase = await createClient();
  const { error } = await supabase.rpc("book_appointment", {
    p_service_id: serviceId,
    p_barber_id: barberId,
    p_starts_at: startsAt,
    p_client_name: clientName,
    // null = no phone (generated types cannot express a nullable SQL argument).
    p_client_phone: phone as string,
  });
  if (error) redirect(withParam(url, "error", error.code === "23P01" ? "taken" : "unavailable"));
  redirect(`/${locale}/staff?day=${day}&done=saved`);
}
