import { beforeAll, describe, expect, it } from "vitest";
import { resetPasswordForShopUser, signInWithIdentifier, signUpClient } from "@/features/auth/service";
import { adminClient, anonClient, randomPhone, SEED, signedIn, unique } from "./helpers";

const admin = adminClient();

/** Second shop with its own owner, to prove isolation between shops. */
const other = { slug: `autre-${unique()}`, ownerEmail: `owner-${unique()}@autre.test`, ownerId: "" };

beforeAll(async () => {
  const { data: shop, error } = await admin
    .from("shops")
    .insert({ slug: other.slug, name: "Autre salon" })
    .select("id")
    .single();
  if (error) throw error;

  const { data: user, error: userError } = await admin.auth.admin.createUser({
    email: other.ownerEmail,
    password: "Password123!",
    email_confirm: true,
    user_metadata: { shop_slug: other.slug, full_name: "Autre propriétaire", phone: randomPhone() },
  });
  if (userError) throw userError;
  other.ownerId = user.user.id;
  await admin.from("profiles").update({ role: "owner" }).eq("id", other.ownerId);
  expect(shop.id).toBeTruthy();
});

describe("shop isolation (RLS)", () => {
  it("a barber cannot read profiles of another shop", async () => {
    const barber = await signedIn(SEED.barber.email);
    const { data } = await barber.from("profiles").select("id").eq("id", other.ownerId);
    expect(data).toEqual([]);
  });

  it("a barber reads profiles of their own shop", async () => {
    const barber = await signedIn(SEED.barber.email);
    const { data } = await barber.from("profiles").select("id").eq("id", SEED.client.id);
    expect(data).toHaveLength(1);
  });

  it("an owner cannot update another shop", async () => {
    const owner = await signedIn(SEED.owner.email);
    const { data } = await owner.from("shops").update({ name: "Piraté" }).eq("slug", other.slug).select();
    expect(data).toEqual([]);
    const { data: shop } = await admin.from("shops").select("name").eq("slug", other.slug).single();
    expect(shop?.name).toBe("Autre salon");
  });

  it("a client only sees their own profile", async () => {
    const phone = randomPhone();
    const client = anonClient();
    const result = await signUpClient({
      supabase: client,
      admin,
      shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Nouveau client", phone, password: "Password123!", email: undefined },
    });
    expect(result).toEqual({ ok: true });
    const { data } = await client.from("profiles").select("id");
    expect(data).toHaveLength(1);
  });
});

describe("roles", () => {
  it("a client cannot change their own role", async () => {
    const client = anonClient();
    const phone = randomPhone();
    await signUpClient({
      supabase: client,
      admin,
      shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Malin", phone, password: "Password123!", email: undefined },
    });
    const { data: me } = await client.auth.getUser();
    const { error } = await client.from("profiles").update({ role: "owner" }).eq("id", me.user!.id);
    expect(error?.code).toBe("42501"); // permission denied for column "role"
    const { data: profile } = await admin.from("profiles").select("role").eq("id", me.user!.id).single();
    expect(profile?.role).toBe("client");
  });

  it("a role passed in sign-up metadata is ignored", async () => {
    const email = `hacker-${unique()}@test.dev`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: "Password123!",
      user_metadata: { shop_slug: SEED.shopSlug, full_name: "Hacker", role: "owner" },
    });
    expect(error).toBeNull();
    const { data: profile } = await admin.from("profiles").select("role").eq("id", data.user!.id).single();
    expect(profile?.role).toBe("client");
  });

  it("sign-up for an unknown shop fails", async () => {
    const { error } = await admin.auth.admin.createUser({
      email: `ghost-${unique()}@test.dev`,
      password: "Password123!",
      user_metadata: { shop_slug: "does-not-exist", full_name: "Ghost" },
    });
    expect(error).not.toBeNull();
  });

  it("nobody can create an account by calling Supabase directly, around the site's checks", async () => {
    const { data, error } = await anonClient().auth.signUp({
      email: `direct-${unique()}@test.dev`,
      password: "Password123!",
      options: { data: { shop_slug: SEED.shopSlug, full_name: "Robot" } },
    });
    expect(error?.code).toBe("signup_disabled");
    expect(data.user).toBeNull();
  });
});

describe("login with email or phone, no SMS", () => {
  it("signs in with an email", async () => {
    const result = await signInWithIdentifier({
      supabase: anonClient(),
      admin,
      identifier: "Owner@Salon.test",
      password: "Password123!",
    });
    expect(result).toEqual({ ok: true });
  });

  it("signs in with a local phone number (0550…) and with +213…", async () => {
    for (const identifier of ["0550 00 00 04", "+213550000004"]) {
      const result = await signInWithIdentifier({ supabase: anonClient(), admin, identifier, password: "Password123!" });
      expect(result).toEqual({ ok: true });
    }
  });

  it("signs in by phone when the account was created with an email", async () => {
    const result = await signInWithIdentifier({
      supabase: anonClient(),
      admin,
      identifier: "0550000002",
      password: "Password123!",
    });
    expect(result).toEqual({ ok: true });
  });

  it("gives the same error for an unknown phone and a wrong password", async () => {
    const unknown = await signInWithIdentifier({ supabase: anonClient(), admin, identifier: "0799999999", password: "x" });
    const wrong = await signInWithIdentifier({ supabase: anonClient(), admin, identifier: "0550000004", password: "wrong-pass" });
    expect(unknown).toEqual({ ok: false, error: "invalid_credentials" });
    expect(wrong).toEqual(unknown);
  });

  it("the phone lookup is not callable from the browser", async () => {
    const { error } = await anonClient().rpc("auth_email_for_phone", { p_phone: SEED.client.phone });
    expect(error).not.toBeNull();
  });

  it("two accounts cannot share a phone number", async () => {
    const input = { locale: "fr" as const, fullName: "Doublon", phone: "+213550000004", password: "Password123!", email: `dup-${unique()}@test.dev` };
    const result = await signUpClient({ supabase: anonClient(), admin, shopSlug: SEED.shopSlug, input });
    expect(result).toEqual({ ok: false, error: "phone_taken" });
  });

  it("two accounts cannot share an email", async () => {
    const input = { locale: "fr" as const, fullName: "Doublon", phone: randomPhone(), password: "Password123!", email: "owner@salon.test" };
    const result = await signUpClient({ supabase: anonClient(), admin, shopSlug: SEED.shopSlug, input });
    expect(result).toEqual({ ok: false, error: "email_taken" });
  });
});

describe("owner password reset", () => {
  async function newClientAccount() {
    const phone = randomPhone();
    const client = anonClient();
    await signUpClient({
      supabase: client,
      admin,
      shopSlug: SEED.shopSlug,
      input: { locale: "fr", fullName: "Oublieux", phone, password: "Password123!", email: undefined },
    });
    const { data } = await client.auth.getUser();
    return { id: data.user!.id, phone };
  }

  it("the owner resets a client's password, who can then log in by phone", async () => {
    const target = await newClientAccount();
    const owner = await signedIn(SEED.owner.email);
    const result = await resetPasswordForShopUser({ supabase: owner, admin, targetUserId: target.id, newPassword: "NewPass2026!" });
    expect(result).toEqual({ ok: true });
    const login = await signInWithIdentifier({ supabase: anonClient(), admin, identifier: target.phone, password: "NewPass2026!" });
    expect(login).toEqual({ ok: true });
  });

  it("a barber cannot reset passwords", async () => {
    const target = await newClientAccount();
    const barber = await signedIn(SEED.barber.email);
    const result = await resetPasswordForShopUser({ supabase: barber, admin, targetUserId: target.id, newPassword: "NewPass2026!" });
    expect(result).toEqual({ ok: false, error: "forbidden" });
  });

  it("an owner of another shop cannot reset passwords here", async () => {
    const target = await newClientAccount();
    const otherOwner = await signedIn(other.ownerEmail);
    const result = await resetPasswordForShopUser({ supabase: otherOwner, admin, targetUserId: target.id, newPassword: "NewPass2026!" });
    expect(result).toEqual({ ok: false, error: "forbidden" });
  });
});
