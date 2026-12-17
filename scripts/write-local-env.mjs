// Writes .env.local from the running local Supabase (used in CI and for first-time setup).
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const raw = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" });
const status = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));

writeFileSync(
  ".env.local",
  [
    `NEXT_PUBLIC_SUPABASE_URL=${status.API_URL}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}`,
    "NEXT_PUBLIC_SHOP_SLUG=mon-salon",
    `SUPABASE_SECRET_KEY=${status.SECRET_KEY}`,
    "",
  ].join("\n"),
);
console.log("Wrote .env.local for the local Supabase stack.");
