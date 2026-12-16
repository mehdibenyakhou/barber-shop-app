import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const admin = adminClient();

/** A barber only these tests use, so walk-ins started "now" never collide between runs. */
let barberId: string;

beforeAll(async () => {
  const { data, error } = await admin
    .from("barbers")
    .insert({ shop_id: SHOP, display_name: `File ${unique()}`.slice(0, 60), sort_order: 999 })
    .select("id")
    .single();
  if (error) throw error;
  barberId = data.id;
});

afterAll(async () => {
  // Keep the visits, but take the test barber out of the "first free barber" choice.
  await admin.from("barbers").update({ active: false }).eq("id", barberId);
});

describe("walk-in queue", () => {
  it("staff add a walk-in, start it with a barber, and the visit appears in the planning", async () => {
    const owner = await signedIn(SEED.owner.email);
    const phone = randomPhone();
    const { data: walkInId, error } = await owner.rpc("add_walk_in", {
      p_service_id: HAIRCUT, p_client_name: "  Sans rendez-vous  ", p_client_phone: phone,
    });
    expect(error).toBeNull();

    const waiting = (await owner.from("walk_ins").select("status, client_name").eq("id", walkInId!).single()).data!;
    expect(waiting).toEqual({ status: "waiting", client_name: "Sans rendez-vous" });

    const { data: appointmentId, error: startError } = await owner.rpc("start_walk_in", {
      p_walk_in_id: walkInId!, p_barber_id: barberId,
    });
    expect(startError).toBeNull();

    const started = (await admin.from("walk_ins").select("status, appointment_id, barber_id").eq("id", walkInId!).single()).data!;
    expect(started).toEqual({ status: "started", appointment_id: appointmentId, barber_id: barberId });

    const visit = (await admin.from("appointments").select("barber_id, client_phone, starts_at, ends_at").eq("id", appointmentId!).single()).data!;
    expect(visit.barber_id).toBe(barberId);
    expect(visit.client_phone).toBe(phone);
    expect(Math.abs(new Date(visit.starts_at).getTime() - Date.now())).toBeLessThan(2 * 60_000);
    expect(new Date(visit.ends_at).getTime() - new Date(visit.starts_at).getTime()).toBeGreaterThan(0);

    // Started twice: refused.
    const again = await owner.rpc("start_walk_in", { p_walk_in_id: walkInId!, p_barber_id: barberId });
    expect(again.error?.code).toBe("22023");
  });

  it("a barber who is busy right now cannot take the walk-in (slot taken)", async () => {
    const owner = await signedIn(SEED.owner.email);
    // The previous test left the test barber busy from now; add a second visit to be sure.
    const { data: walkInId } = await owner.rpc("add_walk_in", { p_service_id: HAIRCUT, p_client_name: "Attend" });
    const { error } = await owner.rpc("start_walk_in", { p_walk_in_id: walkInId!, p_barber_id: barberId });
    expect(error?.code).toBe("23P01");
    const row = (await admin.from("walk_ins").select("status").eq("id", walkInId!).single()).data!;
    expect(row.status).toBe("waiting");

    await owner.rpc("remove_walk_in", { p_walk_in_id: walkInId! });
    const left = (await admin.from("walk_ins").select("status").eq("id", walkInId!).single()).data!;
    expect(left.status).toBe("left");
    const removedTwice = await owner.rpc("remove_walk_in", { p_walk_in_id: walkInId! });
    expect(removedTwice.error?.code).toBe("22023");
  });

  it("clients and visitors can neither add nor see walk-ins", async () => {
    const owner = await signedIn(SEED.owner.email);
    await owner.rpc("add_walk_in", { p_service_id: HAIRCUT, p_client_name: "Privé" });

    const visitor = anonClient();
    const anon = await visitor.rpc("add_walk_in", { p_service_id: HAIRCUT, p_client_name: "Intrus" });
    expect(anon.error).not.toBeNull();
    expect((await visitor.from("walk_ins").select("id")).data ?? []).toHaveLength(0);

    const client = anonClient();
    await signUpClient({
      supabase: client, admin, shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Client file", phone: randomPhone(), password: "Password123!", email: undefined },
    });
    const asClient = await client.rpc("add_walk_in", { p_service_id: HAIRCUT, p_client_name: "Intrus" });
    expect(asClient.error?.code).toBe("42501");
    expect((await client.from("walk_ins").select("id")).data ?? []).toHaveLength(0);
  });

  it("rejects an unknown service", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { error } = await owner.rpc("add_walk_in", {
      p_service_id: "30000000-0000-0000-0000-0000000000ff", p_client_name: "X",
    });
    expect(error?.code).toBe("22023");
  });
});
