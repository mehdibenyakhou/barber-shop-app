import { z } from "zod";

export const PHOTO_BUCKET = "site-photos";
/** Same limit as the storage bucket. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

export const GALLERY_SLOTS = ["gallery-1", "gallery-2", "gallery-3", "gallery-4", "gallery-5", "gallery-6"] as const;
export const FIXED_SLOTS = ["hero", "why", "closing", "login", ...GALLERY_SLOTS] as const;
export type FixedSlot = (typeof FIXED_SLOTS)[number];

/** A place for a picture: a fixed one, or that of a service or barber. The database checks the same shape. */
export type PhotoSlot = FixedSlot | `service-${string}` | `barber-${string}`;

export const photoSlotSchema = z
  .string()
  .regex(/^(hero|why|closing|login|gallery-[1-6]|(service|barber)-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/)
  .transform((slot) => slot as PhotoSlot);

/** Address of the owner's picture for each place that has one. */
export type SitePhotos = Partial<Record<PhotoSlot, string>>;

export function photoUrl(supabaseUrl: string, path: string): string {
  return `${supabaseUrl}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}

/** JPEG files start with these bytes, whatever their name or declared type. */
export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}
