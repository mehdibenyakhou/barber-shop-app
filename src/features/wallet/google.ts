import { createSign } from "node:crypto";
import type { GoogleWalletConfig } from "./config";
import type { PassContent, PassTexts } from "./pass-content";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";

const base64url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** RS256 JSON Web Token signed with the service account key. */
export function signJwt(claims: Record<string, unknown>, privateKey: string): string {
  const unsigned = `${base64url({ alg: "RS256", typ: "JWT" })}.${base64url(claims)}`;
  return `${unsigned}.${createSign("RSA-SHA256").update(unsigned).sign(privateKey, "base64url")}`;
}

const localized = (content: PassContent, key: keyof PassTexts) => ({
  defaultValue: { language: "fr", value: content.texts.fr[key] },
  translatedValues: (["ar", "en"] as const).map((language) => ({ language, value: content.texts[language][key] })),
});

export const classId = (config: GoogleWalletConfig, content: PassContent) => `${config.issuerId}.loyalty-${content.shopSlug}`;
export const objectId = (config: GoogleWalletConfig, clientId: string) => `${config.issuerId}.${clientId}`;

/** The shop's program: shared by every card. */
export function loyaltyClass(config: GoogleWalletConfig, content: PassContent, origin: string) {
  return {
    id: classId(config, content),
    issuerName: content.shopName,
    programName: content.texts.fr.program,
    localizedProgramName: localized(content, "program"),
    programLogo: { sourceUri: { uri: `${origin}/wallet/google-logo.png` } },
    hexBackgroundColor: "#16140f",
    reviewStatus: "UNDER_REVIEW",
  };
}

/** What changes with each stamp or reward. */
export function cardState(content: PassContent) {
  return {
    accountName: content.clientName,
    loyaltyPoints: { localizedLabel: localized(content, "stamps"), balance: { string: content.balance } },
    textModulesData: [
      { id: "reward", localizedHeader: localized(content, "reward"), localizedBody: localized(content, "rewardText") },
    ],
  };
}

/** One client's card. The QR code opens the client file, for the staff only. */
export function loyaltyObject(config: GoogleWalletConfig, content: PassContent, origin: string) {
  return {
    id: objectId(config, content.clientId),
    classId: classId(config, content),
    state: "ACTIVE",
    accountId: content.clientId,
    barcode: { type: "QR_CODE", value: `${origin}/fr/staff/clients/${content.clientId}` },
    ...cardState(content),
  };
}

async function accessToken(config: GoogleWalletConfig): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const assertion = signJwt({ iss: config.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 600 }, config.privateKey);
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Google sign-in failed: ${response.status}`);
  return ((await response.json()) as { access_token: string }).access_token;
}

async function call(token: string, method: "POST" | "PATCH", path: string, body: unknown): Promise<number> {
  const response = await fetch(`${API}/${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok && response.status !== 404 && response.status !== 409) {
    throw new Error(`Google Wallet ${method} ${path.split("/")[0]} failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
  return response.status;
}

async function upsert(token: string, kind: "loyaltyClass" | "loyaltyObject", body: { id: string }) {
  if ((await call(token, "POST", kind, body)) === 409) {
    await call(token, "PATCH", `${kind}/${encodeURIComponent(body.id)}`, body);
  }
}

/** Creates or refreshes the client's card at Google and returns the "save to my wallet" link. */
export async function googleSaveUrl(config: GoogleWalletConfig, content: PassContent, origin: string): Promise<string> {
  const token = await accessToken(config);
  await upsert(token, "loyaltyClass", loyaltyClass(config, content, origin));
  await upsert(token, "loyaltyObject", loyaltyObject(config, content, origin));
  // The card exists at Google, so the link only names it and stays short.
  const jwt = signJwt(
    {
      iss: config.clientEmail,
      aud: "google",
      typ: "savetowallet",
      iat: Math.floor(Date.now() / 1000),
      origins: [origin],
      payload: { loyaltyObjects: [{ id: objectId(config, content.clientId), classId: classId(config, content) }] },
    },
    config.privateKey,
  );
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

/** Shows the new stamps on a card already saved. A client without a Google card (404) is fine. */
export async function updateGoogleCard(config: GoogleWalletConfig, content: PassContent): Promise<void> {
  const token = await accessToken(config);
  await call(token, "PATCH", `loyaltyObject/${encodeURIComponent(objectId(config, content.clientId))}`, cardState(content));
}
