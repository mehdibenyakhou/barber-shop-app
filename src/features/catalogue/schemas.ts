import { z } from "zod";

export const serviceFormSchema = z.object({
  id: z.guid().optional(),
  locale: z.enum(["fr", "ar", "en"]),
  nameFr: z.string().trim().min(1).max(80),
  nameAr: z.string().trim().min(1).max(80),
  nameEn: z.string().trim().min(1).max(80),
  durationMinutes: z.coerce.number().int().min(5).max(480).multipleOf(5),
  price: z.string().trim().min(1),
});

export type ServiceRow = {
  id: string;
  name_fr: string;
  name_ar: string;
  name_en: string;
  duration_minutes: number;
  price_amount: number;
  active: boolean;
  sort_order: number;
};

export function serviceName(service: Pick<ServiceRow, "name_fr" | "name_ar" | "name_en">, locale: string): string {
  if (locale === "ar") return service.name_ar;
  if (locale === "en") return service.name_en;
  return service.name_fr;
}
