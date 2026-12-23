"use server";

import { randomUUID } from "node:crypto";
import { updateTag } from "next/cache";
import { getCurrentProfile } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { HOME_TAG } from "./content";
import { isJpeg, MAX_PHOTO_BYTES, PHOTO_BUCKET, photoSlotSchema } from "./photo-slots";

export type PhotoResult = { ok: true } | { ok: false; error: "forbidden" | "badFile" | "unexpected" };

/** Puts the owner's picture in a place of the site (owner only, also checked by the database and the storage). */
export async function savePhotoAction(formData: FormData): Promise<PhotoResult> {
  const slot = photoSlotSchema.safeParse(formData.get("slot"));
  const file = formData.get("file");
  if (!slot.success || !(file instanceof File) || file.size > MAX_PHOTO_BYTES) return { ok: false, error: "badFile" };
  const profile = await getCurrentProfile();
  if (profile?.role !== "owner") return { ok: false, error: "forbidden" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isJpeg(bytes)) return { ok: false, error: "badFile" };

  const supabase = await createClient();
  const { data: previous } = await supabase
    .from("site_photos")
    .select("path")
    .eq("shop_id", profile.shopId)
    .eq("slot", slot.data)
    .maybeSingle();

  // A new name each time, so the file can be cached for good.
  const path = `${profile.shopId}/${randomUUID()}.jpg`;
  const files = supabase.storage.from(PHOTO_BUCKET);
  const upload = await files.upload(path, bytes, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (upload.error) return failed("upload", upload.error);

  const row = { shop_id: profile.shopId, slot: slot.data, path };
  const { error } = previous
    ? await supabase.from("site_photos").update({ path }).eq("shop_id", row.shop_id).eq("slot", row.slot)
    : await supabase.from("site_photos").insert(row);
  if (error) {
    await files.remove([path]);
    return failed("save", error);
  }
  if (previous) await removeFile(files, previous.path);
  updateTag(HOME_TAG);
  return { ok: true };
}

/** Back to the built-in picture, or to the initial for a barber. */
export async function resetPhotoAction(slotName: string): Promise<PhotoResult> {
  const slot = photoSlotSchema.safeParse(slotName);
  if (!slot.success) return { ok: false, error: "unexpected" };
  const profile = await getCurrentProfile();
  if (profile?.role !== "owner") return { ok: false, error: "forbidden" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_photos")
    .delete()
    .eq("shop_id", profile.shopId)
    .eq("slot", slot.data)
    .select("path");
  if (error) return failed("reset", error);
  for (const { path } of data) await removeFile(supabase.storage.from(PHOTO_BUCKET), path);
  updateTag(HOME_TAG);
  return { ok: true };
}

type Files = ReturnType<Awaited<ReturnType<typeof createClient>>["storage"]["from"]>;

/** The site no longer shows this file: a failure only leaves it unused. */
async function removeFile(files: Files, path: string) {
  const { error } = await files.remove([path]);
  if (error) console.error("old site photo not removed", error.message);
}

function failed(step: string, error: { message: string }): PhotoResult {
  console.error(`site photo ${step} failed`, error.message);
  return { ok: false, error: "unexpected" };
}
