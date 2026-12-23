import type { StaticImageData } from "next/image";
import type { ServiceKind } from "@/features/catalogue/presentation";
import type { FixedSlot } from "./photo-slots";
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
 * The built-in photographs: licensed stock pictures (see docs/PHOTOS.md), shown until
 * the owner puts their own in "Photos". Barbers have none: they get their initial.
 */
export const defaultPhotos: Record<FixedSlot, StaticImageData> = {
  hero,
  why: care,
  closing: tools,
  login: shave,
  "gallery-1": interior,
  "gallery-2": fade,
  "gallery-3": tools,
  "gallery-4": beard,
  "gallery-5": shave,
  "gallery-6": cut,
};

export const servicePhotos: Record<ServiceKind, StaticImageData> = {
  cut,
  fade,
  beard,
  cutBeard: chair,
  shave,
  kids,
  care,
};
