import { execFileSync } from "node:child_process";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { applePass } from "@/features/wallet/apple";
import { appleWalletConfig, googleWalletConfig, siteOrigin } from "@/features/wallet/config";
import { googleSaveUrl, updateGoogleCard } from "@/features/wallet/google";
import type { PassContent } from "@/features/wallet/pass-content";

vi.mock("server-only", () => ({}));

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
const google = { issuerId: "3388000000000000001", clientEmail: "wallet@test.iam.gserviceaccount.com", privateKey };
const text = (rewardText: string) => ({ program: "Carte", stamps: "Tampons", reward: "Récompense", rewardText, client: "Client" });
const content: PassContent = {
  clientId: "50000000-0000-0000-0000-000000000001",
  clientName: "Sofiane",
  shopName: "Mon Salon",
  shopSlug: "mon-salon",
  balance: "3/10",
  texts: { fr: text("Une coupe offerte"), ar: text("قصة شعر مجانية"), en: text("A free haircut") },
};
const ORIGIN = "https://salon.example";

const claimsOf = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString());

afterEach(() => vi.unstubAllGlobals());

/** Google's two services, answering `statuses` in order for the Wallet API. */
function fakeGoogle(statuses: number[]) {
  const calls: { method: string; url: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url.startsWith("https://oauth2.googleapis.com/")) return Response.json({ access_token: "token" });
    calls.push({ method: init.method!, url, body: JSON.parse(String(init.body)) });
    return Response.json({}, { status: statuses.shift() ?? 200 });
  });
  return calls;
}

describe("Google Wallet", () => {
  it("creates the program and the card, then returns a signed save link", async () => {
    const calls = fakeGoogle([200, 200]);
    const url = await googleSaveUrl(google, content, ORIGIN);

    expect(calls.map((c) => `${c.method} ${c.url.split("/v1/")[1]}`)).toEqual(["POST loyaltyClass", "POST loyaltyObject"]);
    expect(calls[1]!.body).toMatchObject({
      id: `${google.issuerId}.${content.clientId}`,
      accountName: "Sofiane",
      loyaltyPoints: { balance: { string: "3/10" } },
      barcode: { type: "QR_CODE", value: `${ORIGIN}/fr/staff/clients/${content.clientId}` },
    });

    expect(url.startsWith("https://pay.google.com/gp/v/save/")).toBe(true);
    const jwt = url.split("/save/")[1]!;
    const [head, body, signature] = jwt.split(".");
    expect(createVerify("RSA-SHA256").update(`${head}.${body}`).verify(publicKey, signature!, "base64url")).toBe(true);
    expect(claimsOf(jwt)).toMatchObject({
      iss: google.clientEmail, aud: "google", typ: "savetowallet", origins: [ORIGIN],
      payload: { loyaltyObjects: [{ id: `${google.issuerId}.${content.clientId}` }] },
    });
  });

  it("refreshes a program and a card that already exist (409)", async () => {
    const calls = fakeGoogle([409, 200, 409, 200]);
    await googleSaveUrl(google, content, ORIGIN);
    expect(calls.map((c) => c.method)).toEqual(["POST", "PATCH", "POST", "PATCH"]);
  });

  it("updates the stamps; a client without a Google card is not an error", async () => {
    const calls = fakeGoogle([404]);
    await expect(updateGoogleCard(google, { ...content, balance: "4/10" })).resolves.toBeUndefined();
    expect(calls[0]).toMatchObject({ method: "PATCH", body: { loyaltyPoints: { balance: { string: "4/10" } } } });
  });

  it("reports a refusal from Google", async () => {
    fakeGoogle([403]);
    await expect(googleSaveUrl(google, content, ORIGIN)).rejects.toThrow("403");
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
    expect(googleWalletConfig({ GOOGLE_WALLET_ISSUER_ID: google.issuerId, GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: "{oops" })).toBeNull();
    expect(appleWalletConfig({})).toBeNull();
    expect(appleWalletConfig({ APPLE_WALLET_PASS_TYPE_ID: "pass.x" })).toBeNull();
  });

  it("reads the service account file, also with escaped line breaks", () => {
    const json = JSON.stringify({ client_email: google.clientEmail, private_key: privateKey.replace(/\n/g, "\\n") });
    expect(googleWalletConfig({ GOOGLE_WALLET_ISSUER_ID: google.issuerId, GOOGLE_WALLET_SERVICE_ACCOUNT_JSON: json })).toEqual({
      ...google, privateKey: privateKey.trim(),
    });
  });

  it("uses the production address on Vercel", () => {
    expect(siteOrigin("http://localhost:3000", {})).toBe("http://localhost:3000");
    expect(siteOrigin("https://preview.example", { VERCEL_PROJECT_PRODUCTION_URL: "salon.example" })).toBe(ORIGIN);
  });
});
