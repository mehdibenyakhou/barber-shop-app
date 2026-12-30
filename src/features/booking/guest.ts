import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { normalizePhone } from "@/lib/auth/identifier";
import { createAdminClient } from "@/lib/supabase/admin";

/** The key of a guest's private link: 32 random bytes. Only its hash is stored. */
export const guestKey = z.string().regex(/^[\w-]{43}$/);
export const newGuestKey = () => randomBytes(32).toString("base64url");
export const hashGuestKey = (key: string) => createHash("sha256").update(key).digest("hex");

export const guestSchema = z.object({
  locale: z.enum(["fr", "ar", "en"]),
  serviceId: z.guid(),
  barber: z.union([z.literal("any"), z.guid()]),
  startsAt: z.iso.datetime(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .max(30)
    .transform((value, ctx) => {
      const phone = normalizePhone(value);
      if (phone) return phone;
      ctx.addIssue({ code: "custom", message: "invalid_phone" });
      return z.NEVER;
    }),
});

/** The appointment behind a private link, or null. */
export async function loadGuestAppointment(key: string) {
  if (!guestKey.safeParse(key).success) return null;
  const { data, error } = await createAdminClient().rpc("guest_appointment", { p_key_hash: hashGuestKey(key) });
  if (error) throw error;
  return data[0] ?? null;
}
