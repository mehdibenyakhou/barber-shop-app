import "server-only";
import type { Database } from "./database.types";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { publicEnv } from "@/lib/env";

/**
 * Privileged client (secret key). Server only: bypasses Row Level Security.
 * Use for narrow tasks only: phone login lookup, login limits, sign-up, login with Google, SMS phone codes, bookings without an account and owner password resets.
 */
export function createAdminClient() {
  const { NEXT_PUBLIC_SUPABASE_URL } = publicEnv();
  const secretKey = z.string().min(1).parse(process.env.SUPABASE_SECRET_KEY);
  return createClient<Database>(NEXT_PUBLIC_SUPABASE_URL, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
