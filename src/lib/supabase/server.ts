import "server-only";
import type { Database } from "./database.types";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";

/** Supabase client bound to the signed-in user's session (Server Components, Server Actions). */
export async function createClient() {
  const cookieStore = await cookies();
  // The Supabase client reads the clock (session expiry): keep it out of prerendering.
  await io();
  const env = publicEnv();

  return createServerClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component: cookies are read-only there.
          // The proxy refreshes the session on every request, so this is safe to ignore.
        }
      },
    },
  });
}
