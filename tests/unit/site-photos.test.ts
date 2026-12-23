import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { toSitePhotos } from "@/features/home/content";
import { isJpeg, photoSlotSchema } from "@/features/home/photo-slots";
import { fitSize } from "@/features/home/resize-photo";

const ID = "20000000-0000-0000-0000-000000000002";

describe("site photos", () => {
  it("knows the places a picture can go", () => {
    for (const slot of ["hero", "gallery-6", `service-${ID}`, `barber-${ID}`]) expect(photoSlotSchema.safeParse(slot).success).toBe(true);
    for (const slot of ["", "gallery-7", "barber-1", `barber-${ID}/../x`, "logo"]) expect(photoSlotSchema.safeParse(slot).success).toBe(false);
  });

  it("gives the public address of each picture and skips unknown places", () => {
    expect(toSitePhotos([{ slot: "hero", path: "shop/a.jpg" }, { slot: "old", path: "shop/b.jpg" }], "https://db.test")).toEqual({
      hero: "https://db.test/storage/v1/object/public/site-photos/shop/a.jpg",
    });
  });

  it("recognises a JPEG by its content", () => {
    expect(isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(true);
    expect(isJpeg(new TextEncoder().encode("<svg onload=alert(1)>"))).toBe(false);
    expect(isJpeg(new Uint8Array())).toBe(false);
  });

  it("makes large pictures smaller and leaves small ones alone", () => {
    expect(fitSize(6000, 4000, 2560)).toEqual({ width: 2560, height: 1707 });
    expect(fitSize(3000, 6000, 2560)).toEqual({ width: 1280, height: 2560 });
    expect(fitSize(800, 600, 2560)).toEqual({ width: 800, height: 600 });
  });
});
