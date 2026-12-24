import type { GoogleWalletConfig } from "./config";
import { federatedToken, signJwt, walletToken } from "./google-auth";
import type { PassContent, PassTexts } from "./pass-content";
import { stampsImagePath } from "./stamps-image";

const API = "https://walletobjects.googleapis.com/walletobjects/v1";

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

/**
 * What is sent again with each stamp or reward. The QR code opens the client file, for the
 * staff only; Google writes the name under it, and would write the account number otherwise.
 */
export function cardState(content: PassContent, origin: string) {
  const stamps = localized(content, "stamps");
  const spoken = (text: { language: string; value: string }) => ({ ...text, value: `${text.value} ${content.balance}` });
  return {
    accountName: content.clientName,
    accountId: content.clientId.slice(0, 8).toUpperCase(),
    barcode: { type: "QR_CODE", value: `${origin}/fr/staff/clients/${content.clientId}`, alternateText: content.clientName },
    heroImage: {
      sourceUri: { uri: `${origin}${stampsImagePath(content.stamps, content.required)}` },
      contentDescription: { defaultValue: spoken(stamps.defaultValue), translatedValues: stamps.translatedValues.map(spoken) },
    },
    loyaltyPoints: { localizedLabel: stamps, balance: { string: content.balance } },
    textModulesData: [
      { id: "reward", localizedHeader: localized(content, "reward"), localizedBody: localized(content, "rewardText") },
    ],
  };
}

/** One client's card. */
export function loyaltyObject(config: GoogleWalletConfig, content: PassContent, origin: string) {
  return {
    id: objectId(config, content.clientId),
    classId: classId(config, content),
    state: "ACTIVE",
    ...cardState(content, origin),
  };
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
  const federated = await federatedToken(config);
  const token = await walletToken(config, federated);
  await upsert(token, "loyaltyClass", loyaltyClass(config, content, origin));
  await upsert(token, "loyaltyObject", loyaltyObject(config, content, origin));
  // The card exists at Google, so the link only names it and stays short.
  const jwt = await signJwt(config, federated, {
    iss: config.clientEmail,
    aud: "google",
    typ: "savetowallet",
    iat: Math.floor(Date.now() / 1000),
    origins: [origin],
    payload: { loyaltyObjects: [{ id: objectId(config, content.clientId), classId: classId(config, content) }] },
  });
  return `https://pay.google.com/gp/v/save/${jwt}`;
}

/** Shows the new stamps on a card already saved. A client without a Google card (404) is fine. */
export async function updateGoogleCard(config: GoogleWalletConfig, content: PassContent, origin: string): Promise<void> {
  const token = await walletToken(config, await federatedToken(config));
  await call(token, "PATCH", `loyaltyObject/${encodeURIComponent(objectId(config, content.clientId))}`, cardState(content, origin));
}
