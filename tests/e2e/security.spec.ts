import { expect, test } from "./fixtures";

test("no page can be framed by another site, and browsers get strict defaults", async ({ request }) => {
  for (const path of ["/fr", "/ar/login", "/fr/manifest.webmanifest"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});
