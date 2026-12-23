import { describe, expect, it } from "vitest";
import { linkGoogle, openSession, profileForGoogle, signUpWithGoogle } from "@/features/auth/google/service";
import { resetPasswordForShopUser, signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED, SEED_PASSWORD, signedIn, unique } from "./helpers";

const admin = adminClient();
const person = (name = "Client Google") => {
  const id = unique();
  return { sub: `sub-${id}`, email: `${id}@gmail.com`, name };
};
const newClient = (google = person(), phone = randomPhone()) =>
  signUpWithGoogle({ admin, shopSlug: SEED.shopSlug, google, input: { fullName: google.name, phone, locale: "fr" } });

describe("login with Google", () => {
  it("creates a client with a phone number, a client file and a session", async () => {
    const google = person();
    const phone = randomPhone();
    const result = await newClient(google, phone);
    if (!result.ok) throw new Error(result.error);
    expect(await profileForGoogle(admin, google.sub)).toBe(result.profileId);

    const client = anonClient();
    await openSession(client, admin, result.profileId);
    const { data } = await client.from("profiles").select("role, phone, email, full_name").single();
    expect(data).toEqual({ role: "client", phone, email: google.email, full_name: google.name });
    const { data: file } = await admin.from("clients").select("phone").eq("profile_id", result.profileId).single();
    expect(file?.phone).toBe(phone);
  });

  it("opens a phone-only account and a staff account", async () => {
    for (const id of [SEED.client.id, SEED.owner.id]) {
      const session = anonClient();
      await openSession(session, admin, id);
      expect((await session.auth.getUser()).data.user?.id).toBe(id);
    }
  });

  it("refuses a phone number that already has an account, and creates nothing", async () => {
    const google = person();
    expect(await newClient(google, SEED.client.phone)).toEqual({ ok: false, error: "phone_taken" });
    expect(await profileForGoogle(admin, google.sub)).toBeNull();
  });

  it("leaves no half-made account when the link fails", async () => {
    const google = person();
    expect((await newClient(google)).ok).toBe(true);
    const phone = randomPhone();
    const again = await newClient({ ...person(), sub: google.sub }, phone);
    expect(again).toEqual({ ok: false, error: "unexpected" });
    const { data } = await admin.from("profiles").select("id").eq("phone", phone);
    expect(data).toEqual([]);
  });

  it("a stranger's account made with someone's Gmail address is never opened or linked by e-mail", async () => {
    const victim = person("Victime");
    await signUpClient({
      supabase: anonClient(),
      admin,
      shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Voleur", phone: randomPhone(), password: "Password123!", email: victim.email },
    });
    expect(await profileForGoogle(admin, victim.sub)).toBeNull();
    const supabase = anonClient();
    const guess = await linkGoogle({ supabase, admin, google: victim, identifier: victim.email, password: "wrong-password" });
    expect(guess).toEqual({ ok: false, error: "invalid_credentials" });
    expect((await supabase.auth.getSession()).data.session).toBeNull();
    expect(await profileForGoogle(admin, victim.sub)).toBeNull();

    // The real owner of the address still gets an account of their own.
    const own = await newClient(victim);
    if (!own.ok) throw new Error(own.error);
    const session = anonClient();
    await openSession(session, admin, own.profileId);
    const { data: profile } = await session.from("profiles").select("full_name, email").single();
    expect(profile).toEqual({ full_name: "Victime", email: null });
  });

  it("links a barber with their password; a password reset by the owner removes the link", async () => {
    const google = person();
    const result = await linkGoogle({
      supabase: anonClient(), admin, google, identifier: SEED.barber2.email, password: SEED_PASSWORD,
    });
    expect(result).toEqual({ ok: true });
    expect(await profileForGoogle(admin, google.sub)).toBe(SEED.barber2.id);

    const owner = await signedIn(SEED.owner.email);
    expect(
      await resetPasswordForShopUser({ supabase: owner, admin, targetUserId: SEED.barber2.id, newPassword: SEED_PASSWORD }),
    ).toEqual({ ok: true });
    expect(await profileForGoogle(admin, google.sub)).toBeNull();
  });

  it("browsers can neither read nor write the links", async () => {
    for (const client of [anonClient(), await signedIn(SEED.owner.email)]) {
      expect((await client.from("google_accounts").select("*")).error?.code).toBe("42501");
      const insert = await client.from("google_accounts").insert({ profile_id: SEED.owner.id, google_sub: "evil" });
      expect(insert.error?.code).toBe("42501");
    }
  });
});
