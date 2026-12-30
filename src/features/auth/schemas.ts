import { z } from "zod";
import { parseIdentifier } from "@/lib/auth/identifier";
import { locales } from "@/i18n/routing";

export const MIN_PASSWORD_LENGTH = 8;

const locale = z.enum(locales);

/**
 * Only plain same-site paths such as /fr/book?..., never another site. Dots, backslashes and
 * double slashes have no place in our paths, and browsers may read them as another address.
 */
export const safeNext = z
  .string()
  .optional()
  .transform((value) => (value && /^\/(fr|ar|en)(\/[\w-]+)*\/?(\?[^#\\]*)?$/.test(value) ? value : undefined));

const fullNameField = z.string().trim().min(1).max(120);

export const signInSchema = z.object({
  locale,
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(200),
  next: safeNext,
});

const newPasswordField = z.string().min(MIN_PASSWORD_LENGTH, "password_too_short").max(200);

/** One identifier is enough: an e-mail or a phone number, as on the login page. */
export const signUpSchema = z
  .object({
    locale,
    fullName: fullNameField,
    identifier: z.string().transform((value, ctx) => {
      const parsed = parseIdentifier(value);
      if (!parsed) {
        ctx.addIssue({ code: "custom", message: "invalid_identifier" });
        return z.NEVER;
      }
      return parsed;
    }),
    password: newPasswordField,
    next: safeNext,
  })
  .transform(({ identifier, ...rest }) => ({
    ...rest,
    phone: identifier.kind === "phone" ? identifier.phone : undefined,
    email: identifier.kind === "email" ? identifier.email : undefined,
  }));

/** After Google, when an account already uses the address. */
export const googleLinkSchema = signInSchema.pick({ locale: true, password: true });

/** After Google, to replace a password it removed. */
export const googlePasswordSchema = z.object({ locale, password: newPasswordField });
