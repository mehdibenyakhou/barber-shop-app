// Runs a command with the local Supabase URL and keys in the environment.
// Usage: node scripts/with-local-supabase-env.mjs <command> [...args]
import { execFileSync, spawnSync } from "node:child_process";

const raw = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" });
const status = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));

const env = {
  ...process.env,
  SUPABASE_URL: status.API_URL,
  SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: status.SECRET_KEY,
};

const [command, ...args] = process.argv.slice(2);
const result = spawnSync("npx", [command, ...args], { stdio: "inherit", env });
process.exit(result.status ?? 1);
