import { describe, expect, it } from "vitest";
import { adminClient, anonClient, SEED, signedIn, unique } from "./helpers";

const SHOP_ID = "00000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const YACINE = "20000000-0000-0000-0000-000000000003";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";

const admin = adminClient();

describe("services (T5)", () => {
  it("the owner creates a service in three languages", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { data, error } = await owner
      .from("services")
      .insert({
        shop_id: SHOP_ID,
        name_fr: `Coupe enfant ${unique()}`,
        name_ar: "قصة أطفال",
        name_en: "Kids haircut",
        duration_minutes: 45,
        price_amount: 150000,
      })
      .select("id, price_amount")
      .single();
    expect(error).toBeNull();
    expect(data?.price_amount).toBe(150000);
  });

  it("rejects a duration that is not a multiple of 5 minutes", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { error } = await owner.from("services").insert({
      shop_id: SHOP_ID, name_fr: "X", name_ar: "X", name_en: "X", duration_minutes: 33, price_amount: 1,
    });
    expect(error?.code).toBe("23514");
  });

  it("barbers and clients cannot edit services", async () => {
    const barber = await signedIn(SEED.barber.email);
    const { data } = await barber.from("services").update({ price_amount: 1 }).eq("id", HAIRCUT).select();
    expect(data).toEqual([]);
    const { error } = await barber.from("services").insert({
      shop_id: SHOP_ID, name_fr: "X", name_ar: "X", name_en: "X", duration_minutes: 30, price_amount: 1,
    });
    expect(error).not.toBeNull();
  });

  it("inactive services are hidden from visitors but visible to staff", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { data: created } = await owner
      .from("services")
      .insert({ shop_id: SHOP_ID, name_fr: `Caché ${unique()}`, name_ar: "مخفي", name_en: "Hidden", duration_minutes: 30, price_amount: 1, active: false })
      .select("id")
      .single();
    const { data: visitor } = await anonClient().from("services").select("id").eq("id", created!.id);
    expect(visitor).toEqual([]);
    const barber = await signedIn(SEED.barber.email);
    const { data: staff } = await barber.from("services").select("id").eq("id", created!.id);
    expect(staff).toHaveLength(1);
  });

  it("a per-barber price only applies to that barber", async () => {
    const { data } = await anonClient().from("barber_service_prices").select("barber_id, price_amount").eq("service_id", HAIRCUT);
    expect(data).toEqual([{ barber_id: "20000000-0000-0000-0000-000000000001", price_amount: 100000 }]);
  });

  it("a per-barber price cannot point to another shop's barber", async () => {
    const { data: shop } = await admin.from("shops").insert({ slug: `x-${unique()}`, name: "X" }).select("id").single();
    const { error } = await admin.from("barber_service_prices").insert({ shop_id: shop!.id, barber_id: KARIM, service_id: HAIRCUT, price_amount: 1 });
    expect(error?.code).toBe("23503");
  });
});

describe("barbers, hours and time off (T6)", () => {
  it("the owner sets hours with a lunch break", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { data: barber } = await owner.from("barbers").insert({ shop_id: SHOP_ID, display_name: `Nouveau ${unique()}`.slice(0, 60) }).select("id").single();
    const { error } = await owner.from("working_hours").insert([
      { shop_id: SHOP_ID, barber_id: barber!.id, weekday: 1, start_minute: 540, end_minute: 780 },
      { shop_id: SHOP_ID, barber_id: barber!.id, weekday: 1, start_minute: 840, end_minute: 1140 },
    ]);
    expect(error).toBeNull();
  });

  it("refuses overlapping periods on the same day", async () => {
    const { error } = await admin.from("working_hours").insert({ shop_id: SHOP_ID, barber_id: KARIM, weekday: 1, start_minute: 600, end_minute: 660 });
    expect(error?.code).toBe("23P01"); // exclusion constraint
  });

  it("a barber sees another barber's hours but cannot change them", async () => {
    const karim = await signedIn(SEED.barber.email);
    const { data: hours } = await karim.from("working_hours").select("id").eq("barber_id", YACINE);
    expect(hours!.length).toBeGreaterThan(0);
    const { data: updated } = await karim.from("working_hours").update({ end_minute: 1200 }).eq("barber_id", YACINE).select();
    expect(updated).toEqual([]);
    const { data: deleted } = await karim.from("working_hours").delete().eq("barber_id", YACINE).select();
    expect(deleted).toEqual([]);
  });

  it("time off is private to staff", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { error } = await owner.from("time_off").insert({
      shop_id: SHOP_ID, barber_id: YACINE, starts_at: "2027-01-10T08:00:00Z", ends_at: "2027-01-10T18:00:00Z", note: "Médecin",
    });
    expect(error).toBeNull();
    const { data: visitor } = await anonClient().from("time_off").select("id");
    expect(visitor ?? []).toEqual([]);
    const karim = await signedIn(SEED.barber.email);
    const { data: staff } = await karim.from("time_off").select("note").eq("barber_id", YACINE);
    expect(staff?.length).toBeGreaterThan(0);
  });

  it("only the owner can make someone a barber, never an owner", async () => {
    const { data: user } = await admin.auth.admin.createUser({
      email: `futur-${unique()}@test.dev`, password: "Password123!", email_confirm: true,
      user_metadata: { shop_slug: SEED.shopSlug, full_name: "Futur barbier" },
    });
    const id = user.user!.id;
    const karim = await signedIn(SEED.barber.email);
    expect((await karim.rpc("set_staff_role", { p_profile_id: id, p_role: "barber" })).error?.code).toBe("42501");
    const owner = await signedIn(SEED.owner.email);
    expect((await owner.rpc("set_staff_role", { p_profile_id: id, p_role: "owner" })).error?.code).toBe("22023");
    expect((await owner.rpc("set_staff_role", { p_profile_id: id, p_role: "barber" })).error).toBeNull();
    const { data } = await admin.from("profiles").select("role").eq("id", id).single();
    expect(data?.role).toBe("barber");
  });
});
