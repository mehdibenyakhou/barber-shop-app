import { describe, expect, it } from "vitest";
import { adminClient, anonClient, randomPhone, SEED, signedIn } from "./helpers";
import { signUpClient } from "@/features/auth/service";

const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const YACINE = "20000000-0000-0000-0000-000000000003";
const admin = adminClient();

/** A random Monday 10:00 or 15:00 (Algiers) between 2044 and 2051: no clash with other test files. */
function randomMondaySlot(): string {
  const base = Date.UTC(2044, 0, 4, 9, 0); // Monday 4 Jan 2044, 10:00 Algiers
  const week = Math.floor(Math.random() * 400);
  const afternoon = Math.random() < 0.5 ? 0 : 5 * 60;
  return new Date(base + week * 7 * 86_400_000 + afternoon * 60_000).toISOString();
}

describe("staff booking by phone", () => {
  it("a barber books for a new client (name + phone), with the same slot rules", async () => {
    const karim = await signedIn(SEED.barber.email);
    const startsAt = randomMondaySlot();
    const { data: id, error } = await karim.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt,
      p_client_name: "Client au téléphone", p_client_phone: randomPhone(),
    });
    expect(error).toBeNull();
    const row = (await admin.from("appointments").select("client_profile_id, client_name").eq("id", id!).single()).data!;
    expect(row.client_profile_id).toBeNull();
    expect(row.client_name).toBe("Client au téléphone");

    const again = await karim.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt, p_client_name: "Autre",
    });
    expect(again.error?.code).toBe("23P01");
    const friday = new Date(new Date(startsAt).getTime() + 4 * 86_400_000).toISOString();
    const closed = await karim.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: friday, p_client_name: "Autre",
    });
    expect(closed.error?.code).toBe("P0001");
  });

  it("booking with an existing client's phone links it to their account", async () => {
    const phone = randomPhone();
    const client = anonClient();
    await signUpClient({
      supabase: client, admin, shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Client fidèle", phone, password: "Password123!", email: undefined },
    });
    const owner = await signedIn(SEED.owner.email);
    const { data: id } = await owner.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: YACINE, p_starts_at: randomMondaySlot(),
      p_client_name: "Client fidèle", p_client_phone: phone,
    });
    const { data } = await client.from("appointments").select("id").eq("id", id!);
    expect(data).toHaveLength(1);
  });
});

describe("done / no-show", () => {
  async function phoneBooking(barberId: string) {
    const owner = await signedIn(SEED.owner.email);
    const { data: id } = await owner.rpc("book_appointment", {
      p_service_id: HAIRCUT, p_barber_id: barberId, p_starts_at: randomMondaySlot(), p_client_name: "Test",
    });
    return id!;
  }

  it("a barber marks their own appointment as no-show, then done", async () => {
    const id = await phoneBooking(KARIM);
    const karim = await signedIn(SEED.barber.email);
    expect((await karim.rpc("set_appointment_status", { p_appointment_id: id, p_status: "no_show" })).error).toBeNull();
    expect((await admin.from("appointments").select("status").eq("id", id).single()).data?.status).toBe("no_show");
    expect((await karim.rpc("set_appointment_status", { p_appointment_id: id, p_status: "done" })).error).toBeNull();
    expect((await admin.from("appointments").select("status").eq("id", id).single()).data?.status).toBe("done");
  });

  it("a barber cannot mark another barber's appointment; the owner can", async () => {
    const id = await phoneBooking(YACINE);
    const karim = await signedIn(SEED.barber.email);
    expect((await karim.rpc("set_appointment_status", { p_appointment_id: id, p_status: "done" })).error?.code).toBe("42501");
    const owner = await signedIn(SEED.owner.email);
    expect((await owner.rpc("set_appointment_status", { p_appointment_id: id, p_status: "done" })).error).toBeNull();
  });

  it("clients cannot change a status", async () => {
    const client = anonClient();
    await signUpClient({
      supabase: client, admin, shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Client", phone: randomPhone(), password: "Password123!", email: undefined },
    });
    const { data: id } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomMondaySlot() });
    expect((await client.rpc("set_appointment_status", { p_appointment_id: id!, p_status: "done" })).error?.code).toBe("42501");
  });

  it("undoing a no-show fails cleanly if the time was given to someone else", async () => {
    const owner = await signedIn(SEED.owner.email);
    const startsAt = randomMondaySlot();
    const { data: first } = await owner.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt, p_client_name: "A" });
    await owner.rpc("set_appointment_status", { p_appointment_id: first!, p_status: "no_show" });
    const second = await owner.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: startsAt, p_client_name: "B" });
    expect(second.error).toBeNull();
    expect((await owner.rpc("set_appointment_status", { p_appointment_id: first!, p_status: "booked" })).error?.code).toBe("23P01");
  });
});
