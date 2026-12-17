import { z } from "zod";
import { normalizeEmail, normalizePhone } from "@/lib/auth/identifier";
import { MIN_PASSWORD_LENGTH } from "@/features/auth/schemas";

const locale = z.enum(["fr", "ar", "en"]);
const optionalText = z.string().trim().optional().transform((v) => (v ? v : undefined));

export const createBarberSchema = z
  .object({
    locale,
    displayName: z.string().trim().min(1).max(60),
    phone: optionalText,
    email: optionalText,
    password: optionalText,
  })
  .transform((value, ctx) => {
    const phone = value.phone ? normalizePhone(value.phone) : undefined;
    const email = value.email ? normalizeEmail(value.email) : undefined;
    if (phone === null) ctx.addIssue({ code: "custom", message: "invalid_phone" });
    if (email === null) ctx.addIssue({ code: "custom", message: "invalid_email" });
    const wantsAccount = Boolean(value.phone || value.email);
    if (wantsAccount && (!value.password || value.password.length < MIN_PASSWORD_LENGTH)) {
      ctx.addIssue({ code: "custom", message: "password_too_short" });
    }
    return { ...value, phone: phone ?? undefined, email: email ?? undefined, wantsAccount };
  });

export const hoursSchema = z.object({
  locale,
  barberId: z.guid(),
  weekday: z.coerce.number().int().min(1).max(7),
  periods: z.string().max(200),
});

export const timeOffSchema = z.object({
  locale,
  barberId: z.guid(),
  startDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: optionalText.pipe(z.string().max(200).optional()),
});

export const priceOverrideSchema = z.object({
  locale,
  barberId: z.guid(),
  serviceId: z.guid(),
  price: z.string().trim().max(20),
});

export const resetPasswordSchema = z.object({
  locale,
  barberId: z.guid(),
  profileId: z.guid(),
  newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(200),
});
