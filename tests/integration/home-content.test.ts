import { describe, expect, it } from "vitest";
import { adminClient, anonClient, SEED, signedIn } from "./helpers";

const SHOP_ID = "00000000-0000-0000-0000-000000000001";
const BEARD = "30000000-0000-0000-0000-000000000002";
const admin = adminClient();

describe("home page content", () => {
  it("everyone reads it, only the owner changes it", async () => {
    const before = (await admin.from("shops").select("home_content").eq("id", SHOP_ID).single()).data!.home_content;
    try {
      const owner = await signedIn(SEED.owner.email);
      const content = { fr: { eyebrow: "Depuis 1998" } };
      const { error } = await owner.from("shops").update({ home_content: content }).eq("id", SHOP_ID);
      expect(error).toBeNull();
      const { data } = await anonClient().from("shops").select("home_content").eq("id", SHOP_ID).single();
      expect(data?.home_content).toEqual(content);

      const barber = await signedIn(SEED.barber.email);
      const { data: changed } = await barber.from("shops").update({ home_content: {} }).eq("id", SHOP_ID).select("id");
      expect(changed ?? []).toEqual([]);
      const { error: anonError } = await anonClient().from("shops").update({ home_content: {} }).eq("id", SHOP_ID);
      expect(anonError).not.toBeNull();
    } finally {
      await admin.from("shops").update({ home_content: before }).eq("id", SHOP_ID);
    }
  });

  it("rejects content that is not an object", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { error } = await owner.from("shops").update({ home_content: ["x"] }).eq("id", SHOP_ID);
    expect(error?.code).toBe("23514");
  });

  it("services are shown on the home page unless the owner hides them", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { data } = await owner.from("services").select("show_on_home").eq("id", BEARD).single();
    expect(data?.show_on_home).toBe(true);
    const barber = await signedIn(SEED.barber.email);
    const { data: hidden } = await barber.from("services").update({ show_on_home: false }).eq("id", BEARD).select("id");
    expect(hidden ?? []).toEqual([]);
  });
});
