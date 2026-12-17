"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const bookSchema = z.object({
  locale: z.enum(["fr", "ar", "en"]),
  serviceId: z.guid(),
  barber: z.union([z.literal("any"), z.guid()]),
  startsAt: z.iso.datetime(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** Confirms a booking. If the slot was taken meanwhile, goes back to fresh slots with a message. */
export async function bookAction(formData: FormData): Promise<void> {
  const parsed = bookSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/");
  const { locale, serviceId, barber, startsAt, day } = parsed.data;
  const back = `/${locale}/book?service=${serviceId}&barber=${barber}&day=${day}`;

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) {
    redirect(`/${locale}/login?next=${encodeURIComponent(back)}`);
  }

  const { data: id, error } = await supabase.rpc("book_appointment", {
    p_service_id: serviceId,
    // null = any barber (generated types cannot express a nullable SQL argument).
    p_barber_id: (barber === "any" ? null : barber) as string,
    p_starts_at: startsAt,
  });
  if (error || !id) {
    const reason = error?.code === "23P01" ? "taken" : "unavailable";
    redirect(`${back}&error=${reason}`);
  }
  redirect(`/${locale}/book/confirmed?id=${id}`);
}
