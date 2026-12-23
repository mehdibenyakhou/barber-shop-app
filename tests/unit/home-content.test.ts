import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { homeContentSchema } = await import("@/features/home/content");

it("still reads the texts saved before contact details existed", () => {
  const saved = { fr: { eyebrow: "Depuis 1998", features: ["Coupe"] } };
  expect(homeContentSchema.parse(saved)).toEqual(saved);
});

it("only takes https links, so no link can run a script", () => {
  for (const instagram of ["javascript:alert(1)", "http://instagram.com/x", "instagram.com/x"]) {
    expect(homeContentSchema.safeParse({ contact: { instagram } }).success).toBe(false);
  }
  expect(homeContentSchema.safeParse({ contact: { instagram: "https://instagram.com/x" } }).success).toBe(true);
});

it("refuses a rating outside 1 to 5", () => {
  expect(homeContentSchema.safeParse({ reviews: [{ name: "A", text: "B", rating: 6 }] }).success).toBe(false);
});
