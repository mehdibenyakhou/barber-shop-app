import { describe, expect, it } from "vitest";
import { adminClient, anonClient, confirmPhone, randomPhone, SEED, signedIn, unique } from "./helpers";
import { signUpClient } from "@/features/auth/service";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const BEARD = "30000000-0000-0000-0000-000000000002";
const KARIM = "20000000-0000-0000-0000-000000000002";
const YACINE = "20000000-0000-0000-0000-000000000003";
const admin = adminClient();

/** A random Monday half-hour (10:00-12:30, 14:00-17:30 Algiers) between 2052 and 2059. */
function randomMondaySlot(): string {
  const base = Date.UTC(2052, 0, 1, 8, 0); // Monday 1 Jan 2052, 09:00 Algiers
  const week = Math.floor(Math.random() * 400);
  const halfHour = Math.floor(Math.random() * 14);
  const minutes = halfHour < 6 ? 60 + halfHour * 30 : 5 * 60 + (halfHour - 6) * 30;
  return new Date(base + week * 7 * 86_400_000 + minutes * 60_000).toISOString();
}

async function newClientAccount(name = "Client T12") {
  const phone = randomPhone();
  const client = anonClient();
  await signUpClient({
    supabase: client, admin, shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName: name, phone, password: "Password123!", email: undefined },
  });
  const { data } = await client.auth.getUser();
  return { client, phone, profileId: data.user!.id };
}

describe("client files", () => {
  it("a new client account gets its file, and phone bookings join the same file", async () => {
    const { client, phone, profileId } = await newClientAccount();
    const file = (await admin.from("clients").select("id, phone").eq("profile_id", profileId).single()).data!;
    expect(file.phone).toBe(phone);

    const { data: online } = await client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomMondaySlot() });
    const owner = await signedIn(SEED.owner.email);
    const { data: byPhone } = await owner.rpc("book_appointment", {
      p_service_id: BEARD, p_barber_id: YACINE, p_starts_at: randomMondaySlot(), p_client_name: "Même client", p_client_phone: phone,
    });
    const { data } = await admin.from("appointments").select("client_id").in("id", [online!, byPhone!]);
    expect(data?.map((r) => r.client_id)).toEqual([file.id, file.id]);
  });

  it("a walk-in phone number gets one file, reused next time", async () => {
    const phone = randomPhone();
    const owner = await signedIn(SEED.owner.email);
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      const { data } = await owner.rpc("book_appointment", {
        p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomMondaySlot(), p_client_name: "Sans compte", p_client_phone: phone,
      });
      ids.push(data!);
    }
    const { data } = await admin.from("appointments").select("client_id").in("id", ids);
    expect(new Set(data?.map((r) => r.client_id)).size).toBe(1);
    expect((await admin.from("clients").select("id").eq("shop_id", SHOP).eq("phone", phone)).data).toHaveLength(1);
  });

  it("total spent equals the sum of the client's completed visits", async () => {
    const { client, profileId } = await newClientAccount();
    const owner = await signedIn(SEED.owner.email);
    const booked: string[] = [];
    for (const [service, barber] of [[HAIRCUT, KARIM], [BEARD, YACINE], [HAIRCUT, YACINE]] as const) {
      const { data } = await client.rpc("book_appointment", { p_service_id: service, p_barber_id: barber, p_starts_at: randomMondaySlot() });
      booked.push(data!);
    }
    await owner.rpc("set_appointment_status", { p_appointment_id: booked[0]!, p_status: "done" });
    await owner.rpc("set_appointment_status", { p_appointment_id: booked[1]!, p_status: "done" });
    await owner.rpc("set_appointment_status", { p_appointment_id: booked[2]!, p_status: "no_show" });

    const fileId = (await admin.from("clients").select("id").eq("profile_id", profileId).single()).data!.id;
    const karim = await signedIn(SEED.barber.email);
    const { data: history, error } = await karim.rpc("client_history", { p_client_id: fileId });
    expect(error).toBeNull();
    expect(history).toHaveLength(3); // a barber sees visits with the other barbers too
    expect((history as { price_amount: number | null }[]).map((h) => h.price_amount)).toEqual([null, null, null]);

    const { data: full } = await owner.rpc("client_history", { p_client_id: fileId });
    const visits = full as { status: string; price_amount: number }[];
    const spent = visits.filter((h) => h.status === "done").reduce((sum, h) => sum + h.price_amount, 0);
    expect(spent).toBe(80000 + 50000);
  });
});

describe("who sees client files and notes", () => {
  it("barbers add notes; the client sees neither the notes nor what the staff saved", async () => {
    const { client, profileId } = await newClientAccount();
    const fileId = (await admin.from("clients").select("id").eq("profile_id", profileId).single()).data!.id;
    const karim = await signedIn(SEED.barber.email);
    const { error } = await karim.from("client_notes").insert({
      shop_id: SHOP, client_id: fileId, author_id: SEED.barber.id, body: "Préfère le dégradé bas",
    });
    expect(error).toBeNull();
    expect((await karim.from("client_notes").select("body").eq("client_id", fileId)).data).toHaveLength(1);

    expect((await client.from("clients").select("id").eq("id", fileId)).data).toEqual([]);
    await confirmPhone(profileId);
    expect((await client.rpc("own_client_id")).data).toBe(fileId);
    expect((await client.from("client_notes").select("body").eq("client_id", fileId)).data).toEqual([]);
    expect((await client.from("client_notes").insert({ shop_id: SHOP, client_id: fileId, author_id: profileId, body: "x" })).error).not.toBeNull();
    expect((await client.rpc("client_history", { p_client_id: fileId })).error?.code).toBe("42501");
  });

  it("a barber reads the name and the phone, never the e-mail; the owner reads it", async () => {
    const phone = randomPhone();
    const email = `${unique()}@test.dev`;
    const { data: file } = await admin.from("clients").insert({ shop_id: SHOP, full_name: "Fiche privée", phone, email }).select("id").single();
    const ids = { p_client_ids: [file!.id] };
    const karim = await signedIn(SEED.barber.email);
    const owner = await signedIn(SEED.owner.email);

    expect((await karim.from("clients").select("full_name, phone").eq("id", file!.id).single()).data).toEqual({ full_name: "Fiche privée", phone });
    for (const table of ["clients", "profiles"]) {
      expect((await karim.from(table).select("email").limit(1)).error?.code).toBe("42501");
      expect((await karim.from(table).select("*").limit(1)).error?.code).toBe("42501");
    }
    // Filtering on the address would reveal it as well.
    expect((await karim.from("clients").select("id").eq("email", email)).error?.code).toBe("42501");
    expect((await karim.rpc("client_emails", ids)).data).toEqual([]);
    const { data: found } = await karim.rpc("search_clients", { p_query: phone.slice(-8) });
    expect(JSON.stringify(found)).toContain(phone);
    expect(JSON.stringify(found)).not.toContain(email);

    expect((await owner.rpc("client_emails", ids)).data).toEqual([{ client_id: file!.id, email }]);
    const { client } = await newClientAccount();
    expect((await client.rpc("client_emails", ids)).data).toEqual([]);
    expect((await anonClient().rpc("client_emails", ids)).error).not.toBeNull();
  });

  it("only the owner edits a client file", async () => {
    const phone = randomPhone();
    const { data: file } = await admin.from("clients").insert({ shop_id: SHOP, full_name: "Avant", phone }).select("id").single();
    const saved = async () => (await admin.from("clients").select("full_name, phone, email").eq("id", file!.id).single()).data;
    const karim = await signedIn(SEED.barber.email);
    for (const change of [{ full_name: "Changé" }, { phone: randomPhone() }, { email: "x@test.dev" }]) {
      expect((await karim.from("clients").update(change).eq("id", file!.id).select("id")).data).toEqual([]);
    }
    expect(await saved()).toEqual({ full_name: "Avant", phone, email: null });

    const owner = await signedIn(SEED.owner.email);
    const { data } = await owner.from("clients").update({ full_name: "Après", email: "x@test.dev" }).eq("id", file!.id).select("id");
    expect(data).toHaveLength(1);
    expect(await saved()).toEqual({ full_name: "Après", phone, email: "x@test.dev" });
  });

  it("a client cannot read other client files", async () => {
    const a = await newClientAccount();
    const b = await newClientAccount();
    const fileB = (await admin.from("clients").select("id").eq("profile_id", b.profileId).single()).data!.id;
    expect((await a.client.from("clients").select("id").eq("id", fileB)).data).toEqual([]);
    expect((await a.client.rpc("search_clients", { p_query: "Client" })).data).toEqual([]);
  });
});

describe("search", () => {
  it("finds a client by part of the name or of the phone, as typed locally", async () => {
    const name = `Rachid ${unique()}`;
    const { phone } = await newClientAccount(name);
    const owner = await signedIn(SEED.owner.email);
    const local = `0${phone.slice(4, 7)} ${phone.slice(7, 9)}`; // "0555 12"
    for (const query of [name.slice(0, 10).toLowerCase(), local, phone.slice(-6)]) {
      const { data, error } = await owner.rpc("search_clients", { p_query: query });
      expect(error).toBeNull();
      expect((data as { phone: string }[]).map((c) => c.phone)).toContain(phone);
    }
  });

  it("answers in under 1 s with 1,000 more clients", async () => {
    const tag = unique();
    const rows = Array.from({ length: 1000 }, (_, i) => ({
      shop_id: SHOP,
      full_name: `Client masse ${tag} ${i}`,
      phone: `+2137${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`,
    }));
    const { error } = await admin.from("clients").upsert(rows, { onConflict: "shop_id,phone", ignoreDuplicates: true });
    expect(error).toBeNull();
    const owner = await signedIn(SEED.owner.email);
    const started = performance.now();
    const { data } = await owner.rpc("search_clients", { p_query: `${tag} 999` });
    expect(performance.now() - started).toBeLessThan(1000);
    expect((data as { full_name: string }[]).map((c) => c.full_name)).toContain(`Client masse ${tag} 999`);
  });
});
