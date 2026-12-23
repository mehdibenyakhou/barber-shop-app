import type { StaticImageData } from "next/image";
import type { ServiceKind } from "@/features/catalogue/presentation";
import beard from "@/assets/photos/beard.jpg";
import care from "@/assets/photos/care.jpg";
import chair from "@/assets/photos/chair.jpg";
import cut from "@/assets/photos/cut.jpg";
import fade from "@/assets/photos/fade.jpg";
import hero from "@/assets/photos/hero.jpg";
import interior from "@/assets/photos/interior.jpg";
import kids from "@/assets/photos/kids.jpg";
import shave from "@/assets/photos/shave.jpg";
import tools from "@/assets/photos/tools.jpg";

/**
 * Every photograph of the site, in one place. They are licensed stock pictures (see
 * docs/PHOTOS.md): to use the shop's own, replace the file and keep its name.
 */
export const photos = { beard, care, chair, cut, fade, hero, interior, kids, shave, tools };

export const servicePhotos: Record<ServiceKind, StaticImageData> = {
  cut,
  fade,
  beard,
  cutBeard: chair,
  shave,
  kids,
  care,
};

/** Portraits, by barber id. A barber without one gets their initial. */
export const barberPortraits: Record<string, StaticImageData> = {};
