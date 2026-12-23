import { describe, expect, it } from "vitest";
import { enterWithGoogle, linkGoogle, openSession, profileForGoogle } from "@/features/auth/google/service";
import { resetPasswordForShopUser, signInWithIdentifier, signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED, SEED_PASSWORD, signedIn, unique } from "./helpers";

const admin = adminClient();
const person = (email?: string) => {
  const id = unique();
  return { sub: `sub-${id}`, email: email ?? `${id}@gmail.com`, name: "Client Google", ownsEmail: true };
};
const enter = (google = person()) => enterWithGoogle({ admin, shopSlug: SEED.shopSlug, google, locale: "fr" });
const signIn = (identifier: string, password: string, supabase = anonClient()) =>
  signInWithIdentifier({ supabase, admin, identifier, password });
const signUp = (input: { phone?: string; email?: string }) =>
  signUpClient({
    supabase: anonClient(), admin, shopSlug: SEED.shopSlug,
    input: { locale: "fr", fullName: "Compte normal", password: SEED_PASSWORD, ...input },
  });

describe("login with Google", () => {
  it("creates a client at once, without a phone number, then opens the same account", async () => {
    const google = person();
    const first = await enter(google);
    if (first.kind !== "open") throw new Error(first.kind);
    expect(first.passwordRemoved).toBe(false);

    const client = anonClient();
    await openSession(client, admin, first.profileId);
    const { data } = await client.from("profiles").select("role, phone, email, full_name").single();
    expect(data).toEqual({ role: "client", phone: null, email: google.email, full_name: google.name });
    const { data: file } = await admin.from("clients").select("full_name").eq("profile_id", first.profileId).single();
    expect(file?.full_name).toBe(google.name);

    // Even after the person changes the address of their Google account.
    expect(await enter({ ...google, email: person().email })).toEqual({ ...first });
  });

  it("opens a phone-only account and a staff account", async () => {
    for (const id of [SEED.client.id, SEED.owner.id]) {
      const session = anonClient();
      await openSession(session, admin, id);
      expect((await session.auth.getUser()).data.user?.id).toBe(id);
    }
  });

  it("opens a client's account by its Gmail address, and shuts out whoever chose the password", async () => {
    const google = person();
    const phone = randomPhone();
    expect(await signUp({ email: google.email, phone })).toEqual({ ok: true });
    const stranger = anonClient();
    expect(await signIn(google.email, SEED_PASSWORD, stranger)).toEqual({ ok: true });

    const entry = await enter(google);
    expect(entry).toMatchObject({ kind: "open", passwordRemoved: true });
    for (const identifier of [google.email, phone]) {
      expect(await signIn(identifier, SEED_PASSWORD)).toEqual({ ok: false, error: "invalid_credentials" });
    }
    expect((await stranger.auth.getUser()).data.user).toBeNull();
    expect((await stranger.auth.refreshSession()).error).not.toBeNull();

    // Only once: the password chosen afterwards stays.
    expect(await enter(google)).toMatchObject({ kind: "open", passwordRemoved: false });
  });

  it("keeps the password of a staff account; a reset by the owner removes the link", async () => {
    const google = person(SEED.barber2.email);
    expect(await enter(google)).toEqual({ kind: "open", profileId: SEED.barber2.id, passwordRemoved: false });
    expect(await signIn(SEED.barber2.email, SEED_PASSWORD)).toEqual({ ok: true });

    const owner = await signedIn(SEED.owner.email);
    expect(
      await resetPasswordForShopUser({ supabase: owner, admin, targetUserId: SEED.barber2.id, newPassword: SEED_PASSWORD }),
    ).toEqual({ ok: true });
    expect(await profileForGoogle(admin, google.sub)).toBeNull();
  });

  it("asks for the password when Google does not run the mailbox", async () => {
    const google = { ...person(`${unique()}@yahoo.example`), ownsEmail: false };
    await signUp({ email: google.email });
    expect(await enter(google)).toEqual({ kind: "ask_password" });
    expect(await profileForGoogle(admin, google.sub)).toBeNull();

    const supabase = anonClient();
    expect(await linkGoogle({ supabase, admin, google, password: "wrong-password" })).toEqual({ ok: false, error: "invalid_credentials" });
    expect((await supabase.auth.getSession()).data.session).toBeNull();
    expect(await profileForGoogle(admin, google.sub)).toBeNull();

    expect(await linkGoogle({ supabase, admin, google, password: SEED_PASSWORD })).toEqual({ ok: true });
    expect(await enter(google)).toMatchObject({ kind: "open", passwordRemoved: false });
    expect(await signIn(google.email, SEED_PASSWORD)).toEqual({ ok: true });
  });

  it("a normal sign-up needs an e-mail or a phone number, not both", async () => {
    const { email } = person();
    const phone = randomPhone();
    expect(await signUp({ email })).toEqual({ ok: true });
    expect(await signUp({ phone })).toEqual({ ok: true });
    for (const identifier of [email, phone]) expect(await signIn(identifier, SEED_PASSWORD)).toEqual({ ok: true });
    expect(await signUp({})).toEqual({ ok: false, error: "invalid_identifier" });
    expect(await signUp({ email })).toEqual({ ok: false, error: "email_taken" });
  });

  it("browsers can neither read nor write the links", async () => {
    for (const client of [anonClient(), await signedIn(SEED.owner.email)]) {
      expect((await client.from("google_accounts").select("*")).error?.code).toBe("42501");
      const insert = await client.from("google_accounts").insert({ profile_id: SEED.owner.id, google_sub: "evil" });
      expect(insert.error?.code).toBe("42501");
    }
  });
});
