import { expect, it } from "vitest";
import { serviceKind } from "@/features/catalogue/presentation";

it.each([
  ["Coupe homme", "Men's haircut", "cut"],
  ["Dégradé", "Fade", "fade"],
  ["Taille de barbe", "Beard trim", "beard"],
  ["Coupe + barbe", "Haircut + beard", "cutBeard"],
  ["Rasage traditionnel", "Traditional shave", "shave"],
  ["Coupe enfant", "Kids haircut", "kids"],
  ["Soin du visage", "Facial care", "care"],
  ["Autre chose", "Something else", "cut"],
])("%s / %s -> %s", (name_fr, name_en, kind) => {
  expect(serviceKind({ name_fr, name_en })).toBe(kind);
});
