import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is missing. Start local Supabase (npx supabase start) and run: npm run test:integration`,
    );
  }
  return value;
}

export const SUPABASE_URL = () => env("SUPABASE_URL");
const PUBLISHABLE_KEY = () => env("SUPABASE_PUBLISHABLE_KEY");
const SECRET_KEY = () => env("SUPABASE_SECRET_KEY");

const noSession = { auth: { autoRefreshToken: false, persistSession: false } };

export function anonClient(): SupabaseClient {
  return createClient(SUPABASE_URL(), PUBLISHABLE_KEY(), noSession);
}

export function adminClient(): SupabaseClient {
  return createClient(SUPABASE_URL(), SECRET_KEY(), noSession);
}

export const SEED_PASSWORD = "Password123!";
export const SEED = {
  shopSlug: "mon-salon",
  owner: { id: "10000000-0000-0000-0000-000000000001", email: "owner@salon.test" },
  barber: { id: "10000000-0000-0000-0000-000000000002", email: "karim@salon.test" },
  barber2: { id: "10000000-0000-0000-0000-000000000003", email: "yacine@salon.test" },
  client: { id: "10000000-0000-0000-0000-000000000004", phone: "+213550000004" },
} as const;

export async function signedIn(email: string, password = SEED_PASSWORD): Promise<SupabaseClient> {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return client;
}

/** Unique suffix so tests can run repeatedly without a database reset. */
export function unique(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** A random valid Algerian mobile number in E.164. */
export function randomPhone(): string {
  const digits = Math.floor(Math.random() * 1e8).toString().padStart(8, "0");
  return `+2135${digits}`;
}

/** The number of an account is confirmed, as by the staff at the first visit. */
export async function confirmPhone(profileId: string): Promise<void> {
  const { error } = await adminClient().from("profiles").update({ phone_confirmed_at: new Date().toISOString() }).eq("id", profileId);
  if (error) throw error;
}
