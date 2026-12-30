import { beforeAll, describe, expect, it } from "vitest";
import { signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, confirmPhone, randomPhone, SEED, signedIn, unique } from "./helpers";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const DAY = 86_400_000;
const admin = adminClient();

beforeAll(async () => {
  await admin.from("shops").update({ loyalty_enabled: true, loyalty_stamps_required: 10, absent_after_days: 30 }).eq("id", SHOP);
});

async function newClient() {
  const client = anonClient();
  await signUpClient({
    supabase: client, admin, shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName: `Fidèle ${unique()}`, phone: randomPhone(), password: "Password123!", email: undefined },
  });
  const profileId = (await client.auth.getUser()).data.user!.id;
  const clientId = (await admin.from("clients").select("id").eq("profile_id", profileId).single()).data!.id as string;
  await confirmPhone(profileId);
  return { client, profileId, clientId };
}

/** A past visit at a random minute, `daysAgo` days ago. */
async function visit(profileId: string, daysAgo: number, status: "booked" | "done" = "booked") {
  for (let attempt = 0; attempt < 10; attempt++) {
    const start = new Date(Date.now() - daysAgo * DAY - Math.floor(Math.random() * 20 * 60) * 60_000);
    const { data, error } = await admin
      .from("appointments")
      .insert({
        shop_id: SHOP, barber_id: KARIM, service_id: HAIRCUT, client_profile_id: profileId, status,
        starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 60_000).toISOString(), price_amount: 80000,
      })
      .select("id")
      .single();
    if (!error) return data.id as string;
    if (error.code !== "23P01") throw error;
  }
  throw new Error("no free minute");
}

const balance = async (clientId: string) => (await admin.rpc("loyalty_balance", { p_client_id: clientId })).data as number;
const giveStamps = async (profileId: string, clientId: string, count: number) => {
  for (let i = 0; i < count; i++) {
    const appointment = await visit(profileId, 400 + i * 3, "done");
    const { error } = await admin.from("loyalty_movements").insert({ shop_id: SHOP, client_id: clientId, delta: 1, reason: "visit", appointment_id: appointment });
    if (error) throw error;
  }
};

describe("stamps", () => {
  it("a paid visit adds one stamp; a free one adds none", async () => {
    const { client, profileId, clientId } = await newClient();
    const owner = await signedIn(SEED.owner.email);
    const pay = async (amount: number) =>
      owner.rpc("checkout_visit", { p_appointment_id: await visit(profileId, 5), p_method: "cash", p_service_amount: amount });

    expect((await pay(80000)).error).toBeNull();
    expect(await balance(clientId)).toBe(1);
    expect((await pay(0)).error).toBeNull();
    expect(await balance(clientId)).toBe(1);
    expect((await client.rpc("loyalty_balance", { p_client_id: clientId })).data).toBe(1);
  });

  it("no stamp while the card is turned off", async () => {
    const { profileId, clientId } = await newClient();
    const owner = await signedIn(SEED.owner.email);
    const appointment = await visit(profileId, 5);
    await admin.from("shops").update({ loyalty_enabled: false }).eq("id", SHOP);
    try {
      expect((await owner.rpc("checkout_visit", { p_appointment_id: appointment, p_method: "cash", p_service_amount: 80000 })).error).toBeNull();
      expect(await balance(clientId)).toBe(0);
    } finally {
      await admin.from("shops").update({ loyalty_enabled: true }).eq("id", SHOP);
    }
  });

  it("a client sees only their own card and cannot add stamps", async () => {
    const a = await newClient();
    const b = await newClient();
    await giveStamps(b.profileId, b.clientId, 1);
    expect((await a.client.rpc("loyalty_balance", { p_client_id: b.clientId })).data).toBe(0);
    expect((await a.client.from("loyalty_movements").select("id").eq("client_id", b.clientId)).data).toEqual([]);
    const appointment = await visit(a.profileId, 5);
    const { error } = await a.client.from("loyalty_movements").insert({ shop_id: SHOP, client_id: a.clientId, delta: 1, reason: "visit", appointment_id: appointment });
    expect(error?.code).toBe("42501");
  });
});

describe("reward", () => {
  it("needs a full card, takes its stamps once, and only the owner gives it", async () => {
    const { client, profileId, clientId } = await newClient();
    const owner = await signedIn(SEED.owner.email);
    const redeem = () => owner.rpc("redeem_loyalty_reward", { p_client_id: clientId });

    await giveStamps(profileId, clientId, 9);
    expect((await redeem()).error?.code).toBe("22023");
    await giveStamps(profileId, clientId, 2);
    expect((await client.rpc("redeem_loyalty_reward", { p_client_id: clientId })).error?.code).toBe("42501");

    const karim = await signedIn(SEED.barber.email);
    expect((await karim.rpc("redeem_loyalty_reward", { p_client_id: clientId })).error?.code).toBe("42501");

    // Two taps at the same time: one reward, the 11th stamp stays.
    const results = await Promise.all([redeem(), redeem()]);
    expect(results.map((r) => r.error?.code ?? "ok").sort()).toEqual(["22023", "ok"]);
    expect(await balance(clientId)).toBe(1);
  });

  it("staff of another shop cannot touch the card", async () => {
    const { data: other } = await admin.from("shops").insert({ slug: `loyalty-${unique()}`, name: "Autre", loyalty_enabled: true }).select("id").single();
    const { data: file } = await admin.from("clients").insert({ shop_id: other!.id, full_name: "Ailleurs" }).select("id").single();
    const owner = await signedIn(SEED.owner.email);
    expect((await owner.rpc("redeem_loyalty_reward", { p_client_id: file!.id })).error?.code).toBe("42501");
    expect((await owner.rpc("remind_absent_client", { p_client_id: file!.id })).error?.code).toBe("42501");
  });
});

describe("absent clients", () => {
  const absentIds = async (staff: Awaited<ReturnType<typeof signedIn>>) => {
    const { data, error } = await staff.rpc("absent_clients");
    expect(error).toBeNull();
    return (data as { client_id: string }[]).map((c) => c.client_id);
  };

  it("lists clients past the delay, without recent visits or a coming booking", async () => {
    const [gone, recent, returning] = [await newClient(), await newClient(), await newClient()];
    // Very long ago, so they stay in the 200 longest absences shown.
    await visit(gone.profileId, 3000, "done");
    await visit(recent.profileId, 3000, "done");
    await visit(recent.profileId, 10, "done");
    await visit(returning.profileId, 3000, "done");
    await visit(returning.profileId, -40);

    const ids = await absentIds(await signedIn(SEED.owner.email));
    expect(ids).toContain(gone.clientId);
    expect(ids).not.toContain(recent.clientId);
    expect(ids).not.toContain(returning.clientId);
    const karim = await signedIn(SEED.barber.email);
    for (const other of [gone.client, karim]) {
      expect((await other.rpc("absent_clients")).error?.code).toBe("42501");
    }
    expect((await karim.rpc("remind_absent_client", { p_client_id: gone.clientId })).error?.code).toBe("42501");
  });

  it("reminds once a week, in the app only", async () => {
    const { client, profileId, clientId } = await newClient();
    await visit(profileId, 3000, "done");
    const owner = await signedIn(SEED.owner.email);
    const remind = () => owner.rpc("remind_absent_client", { p_client_id: clientId });

    expect((await client.rpc("remind_absent_client", { p_client_id: clientId })).error?.code).toBe("42501");
    expect((await remind()).error).toBeNull();
    expect((await remind()).error?.code).toBe("22023");
    const { data } = await client.from("notifications").select("kind, payload").eq("client_id", clientId);
    expect(data).toEqual([{ kind: "absent_client", payload: { shop_name: expect.any(String) } }]);

    await admin.from("notifications").update({ created_at: new Date(Date.now() - 8 * DAY).toISOString() }).eq("client_id", clientId);
    expect((await remind()).error).toBeNull();
  });
});
