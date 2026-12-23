import type { AddressInfo } from "node:net";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { signUpClient } from "@/features/auth/service";
import type { FirebaseConfig } from "@/features/phone/firebase";
import { confirmPhoneSms, sendPhoneSms } from "@/features/phone/service";
import { CODE, fakeFirebase } from "../fake-firebase.mjs";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";

const SHOP = "00000000-0000-0000-0000-000000000001";
const HAIRCUT = "30000000-0000-0000-0000-000000000001";
const KARIM = "20000000-0000-0000-0000-000000000002";
const admin = adminClient();
const google = fakeFirebase();
let config: FirebaseConfig;
let karim: SupabaseClient;
/** Deleted after each test: their SMS count in the 10 of the day. */
const accounts: string[] = [];

beforeAll(async () => {
  await new Promise<void>((resolve) => google.server.listen(0, "127.0.0.1", resolve));
  config = { apiKey: "fake", baseUrl: `http://127.0.0.1:${(google.server.address() as AddressInfo).port}/identitytoolkit.googleapis.com/v1` };
  karim = await signedIn(SEED.barber.email);
});
afterAll(() => void google.server.close());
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
  const { data, error } = await karim.rpc("book_appointment", {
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
    const paid = await karim.rpc("checkout_visit", { p_appointment_id: before, p_method: "cash", p_service_amount: 80000 });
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
    const { client, id, phone, fileId } = await signUp();
    expect((await confirm(client, fileId)).error?.code).toBe("42501");
    expect((await client.from("profiles").update({ phone_confirmed_at: new Date().toISOString() }).eq("id", id)).error?.code).toBe("42501");
    for (const [name, args] of [
      ["reserve_phone_sms", { p_profile_id: id }],
      ["save_phone_sms", { p_id: id, p_session_info: "x" }],
      ["try_phone_sms", { p_profile_id: id }],
      ["confirm_phone_by_sms", { p_profile_id: id, p_phone: phone }],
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
  const send = (profileId: string, recaptchaToken = "robot-check-passed") =>
    sendPhoneSms({ admin, config, profileId, recaptchaToken, locale: "fr" });
  const check = (profileId: string, code: string) => confirmPhoneSms({ admin, config, profileId, code });

  it("the right code confirms the number the SMS went to, and leaves no account at Google", async () => {
    const { client, id, phone, fileId } = await signUp();
    expect(await check(id, CODE)).toEqual({ ok: false, error: "code_expired" }); // nothing sent yet
    expect(await send(id)).toEqual({ ok: true });
    expect(google.sent.at(-1)).toBe(phone);
    expect(await check(id, "999999")).toEqual({ ok: false, error: "wrong_code" });
    expect(await check(id, CODE)).toEqual({ ok: true });
    expect((await client.rpc("own_client_id")).data).toBe(fileId);
    expect(google.accounts.size).toBe(0);
    expect(await send(id)).toEqual({ ok: false, error: "nothing_to_confirm" });
  });

  it("one SMS a minute, and 5 tries for a code", async () => {
    const { id } = await signUp();
    expect(await send(id)).toEqual({ ok: true });
    expect(await send(id)).toEqual({ ok: false, error: "wait" });
    const guesses = await Promise.all(Array.from({ length: 8 }, (_, i) => check(id, `00000${i}`)));
    expect(guesses.filter((g) => !g.ok && g.error === "wrong_code")).toHaveLength(5);
    expect(await check(id, CODE)).toEqual({ ok: false, error: "code_expired" });
  });

  it("a refusal by Google is not a success", async () => {
    const { id } = await signUp();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await send(id, "robot")).toEqual({ ok: false, error: "send_failed" });
    expect(log).toHaveBeenCalledWith("Firebase SMS not sent:", "CAPTCHA_CHECK_FAILED");
    log.mockRestore();
    expect(await check(id, CODE)).toEqual({ ok: false, error: "code_expired" });
  });

  it("never more than the 10 free SMS a day, even all at once", async () => {
    const people = await Promise.all(Array.from({ length: 12 }, () => signUp()));
    const before = google.sent.length;
    const results = await Promise.all(people.map((p) => send(p.id)));
    expect(google.sent.length - before).toBeLessThanOrEqual(10);
    expect(results.filter((r) => r.ok).length).toBe(google.sent.length - before);
    expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.error === "daily_limit")).toBe(true);
    expect(results.filter((r) => !r.ok).length).toBeGreaterThanOrEqual(2);
  });
});
