import { z } from "zod";

/** True when running inside the CI pipeline. */
export function isCi(env: Record<string, string | undefined> = process.env): boolean {
  const value = env.CI?.toLowerCase();
  return value === "true" || value === "1";
}

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
  NEXT_PUBLIC_SHOP_SLUG: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

/** Public configuration (safe for the browser). Next.js inlines NEXT_PUBLIC_* at build time. */
export function publicEnv(): PublicEnv {
  return publicEnvSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SHOP_SLUG: process.env.NEXT_PUBLIC_SHOP_SLUG,
  });
}
