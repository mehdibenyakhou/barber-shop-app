import { beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resetPasswordForShopUser, signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";

// One test per gap found by the security test of 2026-12-23.
const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const admin = adminClient();
let owner: SupabaseClient;

beforeAll(async () => {
  owner = await signedIn(SEED.owner.email);
});

/** A random Monday, 11:00 or 16:00 in Algiers, from 2036 on: no clash with the other files. */
function randomSlot(): string {
  const week = Math.floor(Math.random() * 1500);
  const hours = Math.random() < 0.5 ? 0 : 5;
  return new Date(Date.UTC(2036, 0, 7, 10 + hours) + week * 7 * 86_400_000).toISOString();
}

async function newAccount(phone = randomPhone()) {
  const client = anonClient();
  const result = await signUpClient({
    supabase: client, admin, shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName: "Compte test", phone, password: "Password123!", email: undefined },
  });
  expect(result).toEqual({ ok: true });
  const { data } = await client.auth.getUser();
  return { client, id: data.user!.id };
}

const book = (client: SupabaseClient, extra = {}) =>
  client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomSlot(), ...extra });

describe("visits booked by phone", () => {
  it("another client can neither cancel nor move them, even with the visit's id", async () => {
    const { data: id, error } = await book(owner, { p_client_name: "Par téléphone" });
    expect(error).toBeNull();
    const { client } = await newAccount();
    expect((await client.rpc("cancel_appointment", { p_appointment_id: id })).error?.code).toBe("42501");
    const move = await client.rpc("reschedule_appointment", { p_appointment_id: id, p_starts_at: randomSlot() });
    expect(move.error?.code).toBe("42501");
    expect((await admin.from("appointments").select("status").eq("id", id).single()).data?.status).toBe("booked");
    // The staff still can.
    expect((await owner.rpc("cancel_appointment", { p_appointment_id: id })).error).toBeNull();
  });
});

describe("booking limit", () => {
  it("a client holds at most 5 upcoming visits, even with simultaneous requests", async () => {
    const { client, id } = await newAccount();
    const results = await Promise.all(Array.from({ length: 9 }, () => book(client)));
    expect(results.filter((r) => r.error).every((r) => ["P0011", "23P01"].includes(r.error!.code))).toBe(true);
    expect(results.some((r) => r.error?.code === "P0011")).toBe(true);
    const { data } = await admin.from("appointments").select("id").eq("client_profile_id", id).eq("status", "booked");
    expect(data!.length).toBeLessThanOrEqual(5);
    // Cancelling one frees a place.
    await client.rpc("cancel_appointment", { p_appointment_id: data![0]!.id });
    expect((await book(client)).error).toBeNull();
  });
});

describe("deactivated barber", () => {
  it("loses access to client files at once, and gets it back when reactivated", async () => {
    const { client, id } = await newAccount();
    await owner.rpc("set_staff_role", { p_profile_id: id, p_role: "barber" });
    const { data: barber } = await owner
      .from("barbers").insert({ shop_id: SHOP, display_name: `Ex ${unique()}`.slice(0, 60), profile_id: id }).select("id").single();
    const files = async () => (await client.from("clients").select("id").limit(1)).data!.length;
    expect(await files()).toBe(1);
    await owner.from("barbers").update({ active: false }).eq("id", barber!.id);
    expect(await files()).toBe(0);
    expect((await client.rpc("absent_clients")).error?.code).toBe("42501");
    await owner.from("barbers").update({ active: true }).eq("id", barber!.id);
    expect(await files()).toBe(1);
    await owner.from("barbers").update({ active: false }).eq("id", barber!.id);
  });

  it("deactivating the owner's own barber entry never removes the owner role", async () => {
    const { data: shop } = await admin.from("shops").insert({ slug: `s-${unique()}`, name: "Autre" }).select("id, slug").single();
    const { data: user } = await admin.auth.admin.createUser({
      email: `own-${unique()}@test.dev`, password: "Password123!", email_confirm: true,
      user_metadata: { shop_slug: shop!.slug, full_name: "Autre propriétaire" },
    });
    await admin.from("profiles").update({ role: "owner" }).eq("id", user.user!.id);
    const { data: barber } = await admin
      .from("barbers").insert({ shop_id: shop!.id, display_name: "Moi", profile_id: user.user!.id }).select("id").single();
    await admin.from("barbers").update({ active: false }).eq("id", barber!.id);
    expect((await admin.from("profiles").select("role").eq("id", user.user!.id).single()).data?.role).toBe("owner");
    // Nor can a shop take a login of another shop as its barber.
    const { error } = await owner.from("barbers").insert({ shop_id: SHOP, display_name: "Volé", profile_id: user.user!.id });
    expect(error?.code).toBe("42501");
  });
});

describe("signing up with someone else's phone", () => {
  it("does not reveal the name and e-mail the shop saved for that number", async () => {
    const phone = randomPhone();
    await owner.from("clients").insert({ shop_id: SHOP, full_name: "Vraie Personne", phone, email: "vraie@test.dev" });
    const { client } = await newAccount(phone);
    expect((await client.from("clients").select("full_name, phone")).data).toEqual([]);
    expect((await client.from("clients").select("email")).error?.code).toBe("42501");
  });
});

describe("owner accounts", () => {
  it("one owner cannot reset the password of another owner of the shop", async () => {
    const { id } = await newAccount();
    await admin.from("profiles").update({ role: "owner" }).eq("id", id);
    const result = await resetPasswordForShopUser({ supabase: owner, admin, targetUserId: id, newPassword: "NewPass2026!" });
    expect(result).toEqual({ ok: false, error: "forbidden" });
    await admin.from("profiles").update({ role: "client" }).eq("id", id);
  });
});
