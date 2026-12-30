import type { AddressInfo } from "node:net";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { signUpClient } from "@/features/auth/service";
import type { GatewayConfig } from "@/features/phone/gateway";
import { confirmPhoneSms, sendPhoneSms } from "@/features/phone/service";
import { fakeSmsGateway } from "../fake-sms-gateway.mjs";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const admin = adminClient();
const phoneOfTheShop = fakeSmsGateway();
let config: GatewayConfig;
let karim: SupabaseClient;
let owner: SupabaseClient;
/** Deleted after each test: their SMS count in the 20 of the day. */
const accounts: string[] = [];

beforeAll(async () => {
  await new Promise<void>((resolve) => phoneOfTheShop.server.listen(0, "127.0.0.1", resolve));
  config = { url: `http://127.0.0.1:${(phoneOfTheShop.server.address() as AddressInfo).port}`, username: "shop", password: "secret" };
  [karim, owner] = await Promise.all([signedIn(SEED.barber.email), signedIn(SEED.owner.email)]);
});
afterAll(() => void phoneOfTheShop.server.close());
afterEach(async () => {
  await Promise.all(accounts.splice(0).map((id) => admin.auth.admin.deleteUser(id)));
});

/** A random Monday half-hour (Algiers) between 2052 and 2059: no clash with other test files. */
function randomSlot(): string {
  const halfHour = Math.floor(Math.random() * 6);
  return new Date(Date.UTC(2052, 0, 1, 9, halfHour * 30) + Math.floor(Math.random() * 400) * 7 * 86_400_000).toISOString();
}

/** The staff book for a phone number, as when someone calls the shop. */
async function bookByPhone(phone: string) {
  const { data, error } = await owner.rpc("book_appointment", {
    p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomSlot(), p_client_name: "Vrai client", p_client_phone: phone,
  });
  expect(error).toBeNull();
  return data as string;
}

async function signUp(phone = randomPhone()) {
  const client = anonClient();
  const result = await signUpClient({
    supabase: client, admin, shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName: `Compte ${unique()}`, phone, password: "Password123!", email: undefined },
  });
  expect(result).toEqual({ ok: true });
  const id = (await client.auth.getUser()).data.user!.id;
  accounts.push(id);
  const fileId = (await admin.from("clients").select("id").eq("profile_id", id).single()).data!.id as string;
  const visits = async () => ((await client.from("appointments").select("id")).data ?? []).map((v) => v.id as string);
  return { client, id, phone, fileId, visits };
}

const confirm = (staff: SupabaseClient, fileId: string, confirmed = true) =>
  staff.rpc("confirm_client_phone", { p_client_id: fileId, p_confirmed: confirmed });

describe("an account whose number is not confirmed", () => {
  it("sees no stamps and no visits booked by the staff, before or after signing up", async () => {
    const phone = randomPhone();
    const before = await bookByPhone(phone);
    const { data: file } = await admin.from("clients").select("id").eq("phone", phone).single();
    const paid = await owner.rpc("checkout_visit", { p_appointment_id: before, p_method: "cash", p_service_amount: 80000 });
    expect(paid.error).toBeNull();

    const account = await signUp(phone);
    expect(account.fileId).toBe(file!.id);
    const after = await bookByPhone(phone);
    expect(await account.visits()).toEqual([]);
    expect((await account.client.rpc("own_client_id")).data).toBeNull();
    expect((await account.client.rpc("loyalty_balance", { p_client_id: account.fileId })).data).toBe(0);
    expect((await account.client.rpc("cancel_appointment", { p_appointment_id: after })).error?.code).toBe("42501");
    expect((await admin.from("notifications").select("id").eq("recipient_id", account.id)).data).toEqual([]);

    // Booking online works, and the account sees that visit.
    const own = await account.client.rpc("book_appointment", { p_service_id: HAIRCUT, p_barber_id: KARIM, p_starts_at: randomSlot() });
    expect(own.error).toBeNull();
    expect(await account.visits()).toEqual([own.data]);

    // Confirmed in the shop: everything shows. Undone: it is hidden again.
    expect((await confirm(karim, account.fileId)).error).toBeNull();
    expect((await account.visits()).sort()).toEqual([before, after, own.data].sort());
    expect((await account.client.rpc("loyalty_balance", { p_client_id: account.fileId })).data).toBe(1);
    expect((await confirm(karim, account.fileId, false)).error).toBeNull();
    expect(await account.visits()).toEqual([own.data]);
    expect((await account.client.rpc("own_client_id")).data).toBeNull();
  });

  it("cannot confirm itself, by any road", async () => {
    const { client, id, fileId } = await signUp();
    expect((await confirm(client, fileId)).error?.code).toBe("42501");
    expect((await client.from("profiles").update({ phone_confirmed_at: new Date().toISOString() }).eq("id", id)).error?.code).toBe("42501");
    for (const [name, args] of [
      ["reserve_phone_sms", { p_profile_id: id, p_code_hash: "0".repeat(64) }],
      ["check_phone_sms", { p_profile_id: id, p_code_hash: "0".repeat(64) }],
    ] as const) {
      expect((await client.rpc(name, args)).error?.code, name).toBe("42501");
    }
    // Nor with what it writes in its own sign-up data.
    await client.auth.updateUser({ data: { phone_confirmed_at: "2026-01-01" } });
    expect((await client.rpc("own_client_id")).data).toBeNull();
  });

  it("only the staff of its shop confirm it", async () => {
    const { data: other } = await admin.from("shops").insert({ slug: `phone-${unique()}`, name: "Autre" }).select("id").single();
    const { data: file } = await admin.from("clients").insert({ shop_id: other!.id, full_name: "Ailleurs" }).select("id").single();
    expect((await confirm(karim, file!.id)).error?.code).toBe("42501");
    // A file without an account has nothing to confirm.
    const { data: walkIn } = await admin.from("clients").insert({ shop_id: SHOP, full_name: "De passage", phone: randomPhone() }).select("id").single();
    expect((await confirm(karim, walkIn!.id)).error?.code).toBe("22023");
  });
});

describe("SMS code", () => {
  const send = (profileId: string, gateway = config) =>
    sendPhoneSms({ admin, config: gateway, profileId, text: (code) => `Mon Salon : ${code}` });
  const check = (profileId: string, code: string) => confirmPhoneSms({ admin, profileId, code });
  const codeFor = (phone: string) => /\d{6}$/.exec(phoneOfTheShop.sent.findLast((sms) => sms.phone === phone)!.text)![0];
  const otherThan = (code: string, i = 1) => String((Number(code) + i) % 1_000_000).padStart(6, "0");

  it("the right code confirms the number the SMS went to, once", async () => {
    const { client, id, phone, fileId } = await signUp();
    expect(await check(id, "123456")).toEqual({ ok: false, error: "code_expired" }); // nothing sent yet
    expect(await send(id)).toEqual({ ok: true });
    const code = codeFor(phone);
    expect(await check(id, otherThan(code))).toEqual({ ok: false, error: "wrong_code" });
    expect(await check(id, code)).toEqual({ ok: true });
    expect((await client.rpc("own_client_id")).data).toBe(fileId);
    expect(await send(id)).toEqual({ ok: false, error: "nothing_to_confirm" });
    // Taken back by the staff: the same code does not work again.
    expect((await confirm(karim, fileId, false)).error).toBeNull();
    expect(await check(id, code)).toEqual({ ok: false, error: "code_expired" });
  });

  it("does not work for another account, nor for another number", async () => {
    const [a, b] = await Promise.all([signUp(), signUp()]);
    expect(await send(a.id)).toEqual({ ok: true });
    expect(await send(b.id)).toEqual({ ok: true });
    const code = codeFor(a.phone);
    if (code !== codeFor(b.phone)) expect(await check(b.id, code)).toEqual({ ok: false, error: "wrong_code" });
    expect((await admin.from("profiles").update({ phone: randomPhone() }).eq("id", a.id)).error).toBeNull();
    expect(await check(a.id, code)).toEqual({ ok: false, error: "code_expired" });
  });

  it("one SMS a minute, and 5 tries for a code", async () => {
    const { id, phone } = await signUp();
    expect(await send(id)).toEqual({ ok: true });
    expect(await send(id)).toEqual({ ok: false, error: "wait" });
    const code = codeFor(phone);
    const guesses = await Promise.all(Array.from({ length: 8 }, (_, i) => check(id, otherThan(code, i + 1))));
    expect(guesses.filter((g) => !g.ok && g.error === "wrong_code")).toHaveLength(5);
    expect(await check(id, code)).toEqual({ ok: false, error: "code_expired" });
  });

  it("a refusal by the gateway is not a success", async () => {
    const { id } = await signUp();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await send(id, { ...config, password: "wrong" })).toEqual({ ok: false, error: "send_failed" });
    expect(log).toHaveBeenCalledWith("SMS not sent:", "Unauthorized");
    log.mockRestore();
  });

  it("never more than 20 SMS a day, even all at once", async () => {
    const people = await Promise.all(Array.from({ length: 22 }, () => signUp()));
    const before = phoneOfTheShop.sent.length;
    const results = await Promise.all(people.map((p) => send(p.id)));
    expect(phoneOfTheShop.sent.length - before).toBeLessThanOrEqual(20);
    expect(results.filter((r) => r.ok).length).toBe(phoneOfTheShop.sent.length - before);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.error === "daily_limit")).toBe(true);
    expect(results.filter((r) => !r.ok).length).toBeGreaterThanOrEqual(2);
  }, 30_000);
});
