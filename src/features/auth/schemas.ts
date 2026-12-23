import { z } from "zod";
import { normalizeEmail, normalizePhone } from "@/lib/auth/identifier";
import { locales } from "@/i18n/routing";

export const MIN_PASSWORD_LENGTH = 8;

const locale = z.enum(locales);

/** Only same-site paths such as /fr/book?..., never another site. */
export const safeNext = z
  .string()
  .optional()
  .transform((value) => (value && /^\/(fr|ar|en)(\/|\?|$)/.test(value) && !value.startsWith("//") ? value : undefined));

const fullNameField = z.string().trim().min(1).max(120);

const phoneField = z
  .string()
  .transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "invalid_phone" });
      return z.NEVER;
    }
    return phone;
  });

export const signInSchema = z.object({
  locale,
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
  next: safeNext,
});

export const signUpSchema = z.object({
  locale,
  fullName: fullNameField,
  phone: phoneField,
  email: z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (!value || value.trim() === "") return undefined;
      const email = normalizeEmail(value);
      if (!email) {
        ctx.addIssue({ code: "custom", message: "invalid_email" });
        return z.NEVER;
      }
      return email;
    }),
  password: z.string().min(MIN_PASSWORD_LENGTH, "password_too_short").max(200),
  next: safeNext,
});

/** After Google, for a new client: Google gives no phone number. */
export const googleSignUpSchema = z.object({ locale, fullName: fullNameField, phone: phoneField });

/** After Google, for someone who already has an account here. */
export const googleLinkSchema = signInSchema.omit({ next: true });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
