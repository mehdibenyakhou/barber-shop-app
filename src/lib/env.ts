/** True when running inside the CI pipeline. Small helper so the scaffold has a tested module. */
export function isCi(env: Record<string, string | undefined> = process.env): boolean {
  const value = env.CI?.toLowerCase();
  return value === "true" || value === "1";
}
