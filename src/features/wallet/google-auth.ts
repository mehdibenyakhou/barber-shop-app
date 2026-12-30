import { getVercelOidcToken } from "@vercel/oidc";
import type { GoogleWalletConfig } from "./config";

/*
 * Google blocks downloadable service account keys on this project, so there is none.
 * Vercel gives each deployment a short-lived identity token; Google trusts it (Workload
 * Identity Federation) and lets it act as the service account. Setup: docs/WALLET.md.
 */
const STS_URL = "https://sts.googleapis.com/v1/token";
const CREDENTIALS = "https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts";
const WALLET_SCOPE = "https://www.googleapis.com/auth/wallet_object.issuer";

async function post<T>(step: string, url: string, body: unknown, token?: string): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Google ${step} failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  return (await response.json()) as T;
}

/** Trades Vercel's identity token for a Google token that may only use the service account. */
export async function federatedToken(config: GoogleWalletConfig): Promise<string> {
  const { access_token } = await post<{ access_token: string }>("identity check", STS_URL, {
    grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
    audience: `//iam.googleapis.com/${config.identityProvider}`,
    scope: "https://www.googleapis.com/auth/cloud-platform",
    requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
    subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
    subjectToken: await getVercelOidcToken(),
  });
  return access_token;
}

/** Access to the Wallet API, as the service account. */
export async function walletToken(config: GoogleWalletConfig, federated: string): Promise<string> {
  const url = `${CREDENTIALS}/${config.clientEmail}:generateAccessToken`;
  const { accessToken } = await post<{ accessToken: string }>("account access", url, { scope: [WALLET_SCOPE], lifetime: "600s" }, federated);
  return accessToken;
}

/** JSON Web Token signed by Google with the service account's own key, which never leaves Google. */
export async function signJwt(config: GoogleWalletConfig, federated: string, claims: Record<string, unknown>): Promise<string> {
  const url = `${CREDENTIALS}/${config.clientEmail}:signJwt`;
  return (await post<{ signedJwt: string }>("signature", url, { payload: JSON.stringify(claims) }, federated)).signedJwt;
}
