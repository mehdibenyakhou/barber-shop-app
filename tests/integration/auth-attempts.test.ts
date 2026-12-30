import { describe, expect, it } from "vitest";
import {
  giveBackAttempt,
  SIGN_IN_LIMITS,
  SIGN_UP_LIMITS,
  takeSignInAttempt,
  takeSignUpAttempt,
} from "@/features/auth/attempts";
import { adminClient, anonClient, SEED, signedIn, unique } from "./helpers";

const admin = adminClient();
const tryLogin = (visitor: string | null, identifier: string) => takeSignInAttempt(admin, visitor, identifier);

describe("login attempts are counted per visitor", () => {
  it("stops guessing on one account, however the phone number is written", async () => {
    const visitor = unique();
    const forms = ["0550 00 00 04", "+213550000004", "00213550000004"];
    for (let i = 0; i < SIGN_IN_LIMITS.sameAccount; i++) {
      expect((await tryLogin(visitor, forms[i % 3]!)).allowed).toBe(true);
    }
    for (const form of forms) expect((await tryLogin(visitor, form)).allowed).toBe(false);
    // The same visitor can still open another account, and other visitors are not touched.
    expect((await tryLogin(visitor, "someone@test.dev")).allowed).toBe(true);
    expect((await tryLogin(unique(), "0550000004")).allowed).toBe(true);
  });

  it("stops trying many accounts", async () => {
    const visitor = unique();
    for (let i = 0; i < SIGN_IN_LIMITS.visitor; i++) {
      expect((await tryLogin(visitor, `target-${i}@test.dev`)).allowed).toBe(true);
    }
    expect((await tryLogin(visitor, "target-new@test.dev")).allowed).toBe(false);
  });

  it("lets no extra attempt through when many arrive together", async () => {
    const visitor = unique();
    const results = await Promise.all(Array.from({ length: 25 }, () => tryLogin(visitor, "race@test.dev")));
    expect(results.filter((r) => r.allowed)).toHaveLength(SIGN_IN_LIMITS.sameAccount);
  });

  it("a good login is not counted, and does not clear the wrong ones", async () => {
    const visitor = unique();
    for (let i = 0; i < SIGN_IN_LIMITS.sameAccount - 1; i++) await tryLogin(visitor, "victim@test.dev");
    for (let i = 0; i < SIGN_IN_LIMITS.visitor; i++) {
      const own = await tryLogin(visitor, "own@test.dev");
      expect(own.allowed).toBe(true);
      await giveBackAttempt(admin, own);
    }
    expect((await tryLogin(visitor, "victim@test.dev")).allowed).toBe(true);
    expect((await tryLogin(visitor, "victim@test.dev")).allowed).toBe(false);
  });

  it("limits new accounts, apart from logins", async () => {
    const visitor = unique();
    for (let i = 0; i < SIGN_UP_LIMITS.visitor; i++) {
      expect((await takeSignUpAttempt(admin, visitor)).allowed).toBe(true);
    }
    expect((await takeSignUpAttempt(admin, visitor)).allowed).toBe(false);
    expect((await tryLogin(visitor, "0550000004")).allowed).toBe(true);
  });

  it("browsers can neither count, nor give back, nor fill somebody's limit", async () => {
    for (const client of [anonClient(), await signedIn(SEED.owner.email)]) {
      const take = await client.rpc("take_auth_attempt", { p_buckets: ["x"], p_limits: [1], p_window_seconds: 60 });
      expect(take.error?.code).toBe("42501");
      const back = await client.rpc("give_back_auth_attempt", { p_attempt_id: crypto.randomUUID() });
      expect(back.error?.code).toBe("42501");
    }
  });
});
