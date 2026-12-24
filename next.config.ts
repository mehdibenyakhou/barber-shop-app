import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// No page may be shown inside another site (clickjacking), and browsers get strict defaults.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** Pictures the owner sends are served by Supabase Storage. */
function sitePhotos(): NextConfig["images"] {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) return undefined; // the CI build has no configuration
  const { protocol, hostname, port } = new URL(url);
  return {
    remotePatterns: [
      { protocol: protocol === "https:" ? "https" : "http", hostname, port, pathname: "/storage/v1/object/public/site-photos/**", search: "" },
    ],
    // Local Supabase only: the image optimizer refuses private addresses by default.
    dangerouslyAllowLocalIP: hostname === "127.0.0.1" || hostname === "localhost",
  };
}

const nextConfig: NextConfig = {
  // The sign-up human check (BotID) only works on Vercel: builds made elsewhere leave it out.
  env: { NEXT_PUBLIC_HUMAN_CHECK: process.env.VERCEL ? "1" : "" },
  images: sitePhotos(),
  // Pictures are made smaller in the browser first (4 MB at most, see photo-slots.ts).
  experimental: { serverActions: { bodySizeLimit: "4.4mb" } },
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  cacheComponents: true,
  partialPrefetching: true,
  // The Apple Wallet card is built on the server from these images.
  outputFileTracingIncludes: { "/api/wallet/apple": ["./public/wallet/apple/*.png"] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
