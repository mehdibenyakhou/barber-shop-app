import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { applePass } from "@/features/wallet/apple";
import { appleWalletConfig, googleWalletConfig, siteOrigin } from "@/features/wallet/config";
import { googleSaveUrl, updateGoogleCard } from "@/features/wallet/google";
import type { PassContent } from "@/features/wallet/pass-content";
import { parseStamps, stampsImagePath, stampsSvg } from "@/features/wallet/stamps-image";

vi.mock("server-only", () => ({}));

vi.mock("@vercel/oidc", () => ({ getVercelOidcToken: async () => "vercel-token" }));

const PROVIDER = "projects/123456789/locations/global/workloadIdentityPools/vercel/providers/vercel";
const google = { issuerId: "3388000000000000001", clientEmail: "wallet@test.iam.gserviceaccount.com", identityProvider: PROVIDER };
const text = (rewardText: string) => ({ program: "Carte", stamps: "Tampons", reward: "Récompense", rewardText, client: "Client" });
const content: PassContent = {
  clientId: "50000000-0000-0000-0000-000000000001",
  clientName: "Sofiane",
  shopName: "Mon Salon",
  shopSlug: "mon-salon",
  balance: "3/10",
  stamps: 3,
  required: 10,
  texts: { fr: text("Une coupe offerte"), ar: text("قصة شعر مجانية"), en: text("A free haircut") },
};
const ORIGIN = "https://salon.example";

afterEach(() => vi.unstubAllGlobals());

type Call = { method: string; url: string; auth: string | undefined; body: Record<string, unknown> };

/** Google's services: identity (`auth`), then the Wallet API (`wallet`) answering `statuses` in order. */
function fakeGoogle(statuses: number[], identityStatus = 200) {
  const auth: Call[] = [];
  const wallet: Call[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const call = {
      method: init.method!, url, body: JSON.parse(String(init.body)),
      auth: (init.headers as Record<string, string>).authorization,
    };
    if (url.startsWith("https://walletobjects.googleapis.com/")) {
      wallet.push(call);
      return Response.json({}, { status: statuses.shift() ?? 200 });
    }
    auth.push(call);
    if (url.startsWith("https://sts.googleapis.com/")) return Response.json({ access_token: "federated" }, { status: identityStatus });
    return Response.json(url.endsWith(":signJwt") ? { signedJwt: "signed.by.google" } : { accessToken: "wallet-token" });
  });
  return { auth, wallet };
}

describe("Google Wallet", () => {
  it("creates the program and the card, then returns a signed save link", async () => {
    const { auth, wallet: calls } = fakeGoogle([200, 200]);
    const url = await googleSaveUrl(google, content, ORIGIN);

    expect(calls.map((c) => `${c.method} ${c.url.split("/v1/")[1]}`)).toEqual(["POST loyaltyClass", "POST loyaltyObject"]);
    expect(calls[1]!.body).toMatchObject({
      id: `${google.issuerId}.${content.clientId}`,
      accountName: "Sofiane",
      loyaltyPoints: { balance: { string: "3/10" } },
      barcode: { type: "QR_CODE", value: `${ORIGIN}/fr/staff/clients/${content.clientId}`, alternateText: "Sofiane" },
      heroImage: { sourceUri: { uri: `${ORIGIN}/api/wallet/stamps/3-10.png` } },
      accountId: "50000000",
    });

    expect(calls.every((c) => c.auth === "Bearer wallet-token")).toBe(true);

    // The link is signed by Google, as the service account: the site holds no key.
    expect(url).toBe("https://pay.google.com/gp/v/save/signed.by.google");
    const signature = auth.find((c) => c.url.endsWith(`/${google.clientEmail}:signJwt`))!;
    expect(signature.auth).toBe("Bearer federated");
    expect(JSON.parse(String(signature.body.payload))).toMatchObject({
      iss: google.clientEmail, aud: "google", typ: "savetowallet", origins: [ORIGIN],
      payload: { loyaltyObjects: [{ id: `${google.issuerId}.${content.clientId}` }] },
    });
  });

  it("proves who it is with Vercel's token, limited to the Wallet API", async () => {
    const { auth } = fakeGoogle([200]);
    await updateGoogleCard(google, content, ORIGIN);
    expect(auth.map((c) => c.body)).toMatchObject([
      { subjectToken: "vercel-token", audience: `//iam.googleapis.com/${PROVIDER}` },
      { scope: ["https://www.googleapis.com/auth/wallet_object.issuer"] },
    ]);
  });

  it("stops when Google does not trust the deployment", async () => {
    const { wallet } = fakeGoogle([], 403);
    await expect(googleSaveUrl(google, content, ORIGIN)).rejects.toThrow("identity check failed: 403");
    expect(wallet).toEqual([]);
  });

  it("refreshes a program and a card that already exist (409)", async () => {
    const { wallet: calls } = fakeGoogle([409, 200, 409, 200]);
    await googleSaveUrl(google, content, ORIGIN);
    expect(calls.map((c) => c.method)).toEqual(["POST", "PATCH", "POST", "PATCH"]);
  });

  it("updates the stamps; a client without a Google card is not an error", async () => {
    const { wallet: calls } = fakeGoogle([404]);
    await expect(updateGoogleCard(google, { ...content, balance: "4/10", stamps: 4 }, ORIGIN)).resolves.toBeUndefined();
    expect(calls[0]).toMatchObject({ method: "PATCH", body: { loyaltyPoints: { balance: { string: "4/10" } }, heroImage: { sourceUri: { uri: `${ORIGIN}/api/wallet/stamps/4-10.png` } } } });
  });

  it("reports a refusal from Google", async () => {
    fakeGoogle([403]);
    await expect(googleSaveUrl(google, content, ORIGIN)).rejects.toThrow("403");
  });
});

describe("picture of the stamps", () => {
  it.each([[0, 10], [3, 10], [10, 10], [2, 2], [7, 20]])("draws %i of %i, all inside the picture", (stamps, required) => {
    const svg = stampsSvg(stamps, required);
    expect(svg.match(/url\(#coin\)/g) ?? []).toHaveLength(stamps);
    expect(svg.match(/stroke-dasharray/g) ?? []).toHaveLength(required - stamps);
    for (const [, x, y, r] of svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="url/g)) {
      expect(Number(x) - Number(r)).toBeGreaterThanOrEqual(0);
      expect(Number(x) + Number(r)).toBeLessThanOrEqual(1032);
      expect(Number(y) - Number(r)).toBeGreaterThanOrEqual(0);
      expect(Number(y) + Number(r)).toBeLessThanOrEqual(812);
    }
  });

  it("only answers to cards a shop can have", () => {
    expect(parseStamps(stampsImagePath(3, 10).split("/").pop()!)).toEqual({ stamps: 3, required: 10 });
    for (const file of ["11-10.png", "0-1.png", "0-21.png", "3-10", "a-10.png", "-1-10.png"]) expect(parseStamps(file)).toBeNull();
  });
});

describe("Apple Wallet", () => {
  let dir: string;
  let config: NonNullable<ReturnType<typeof appleWalletConfig>>;

  // Self-signed certificates: same format as Apple's, not trusted by an iPhone.
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "pass-"));
    const cert = (name: string) =>
      execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", `/CN=${name}`, "-keyout", `${dir}/${name}.key`, "-out", `${dir}/${name}.crt`], { stdio: "ignore" });
    cert("signer");
    cert("wwdr");
    const read = (f: string) => readFileSync(join(dir, f), "utf8");
    config = appleWalletConfig({
      APPLE_WALLET_PASS_TYPE_ID: "pass.test.loyalty", APPLE_WALLET_TEAM_ID: "ABCDE12345",
      APPLE_WALLET_CERT: read("signer.crt"), APPLE_WALLET_KEY: read("signer.key").replace(/\n/g, "\\n"), APPLE_WALLET_WWDR_CERT: read("wwdr.crt"),
    })!;
    return () => rmSync(dir, { recursive: true, force: true });
  });

  it("builds a card with a valid signature, the stamps and the three languages", async () => {
    const file = join(dir, "card.pkpass");
    writeFileSync(file, await applePass(config, content, ORIGIN));
    const out = join(dir, "card");
    execFileSync("unzip", ["-q", file, "-d", out]);

    const pass = JSON.parse(readFileSync(join(out, "pass.json"), "utf8"));
    expect(pass).toMatchObject({ serialNumber: content.clientId, passTypeIdentifier: "pass.test.loyalty", teamIdentifier: "ABCDE12345" });
    expect(pass.storeCard.headerFields[0].value).toBe("3/10");
    expect(readFileSync(join(out, "ar.lproj/pass.strings"), "utf8")).toContain("قصة شعر مجانية");

    // openssl fails, and this throws, if the signature does not match the manifest.
    execFileSync("openssl", ["cms", "-verify", "-noverify", "-inform", "DER", "-in", join(out, "signature"), "-content", join(out, "manifest.json"), "-binary", "-out", "/dev/null"], { stdio: "ignore" });
  });
});

describe("wallet settings", () => {
  it("are off when missing or unusable, so the buttons stay hidden", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(googleWalletConfig({})).toBeNull();
    expect(googleWalletConfig({ GOOGLE_WALLET_ISSUER_ID: google.issuerId, GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL: google.clientEmail })).toBeNull();
    expect(appleWalletConfig({})).toBeNull();
    expect(appleWalletConfig({ APPLE_WALLET_PASS_TYPE_ID: "pass.x" })).toBeNull();
  });

  it.each([PROVIDER, `https://iam.googleapis.com/${PROVIDER}`, `//iam.googleapis.com/${PROVIDER}`])("accepts the provider as %s", (provider) => {
    expect(googleWalletConfig({
      GOOGLE_WALLET_ISSUER_ID: google.issuerId, GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL: google.clientEmail, GOOGLE_WALLET_IDENTITY_PROVIDER: provider,
    })).toEqual(google);
  });

  it("uses the production address on Vercel", () => {
    expect(siteOrigin("http://localhost:3000", {})).toBe("http://localhost:3000");
    expect(siteOrigin("https://preview.example", { VERCEL_PROJECT_PRODUCTION_URL: "salon.example" })).toBe(ORIGIN);
  });
});
