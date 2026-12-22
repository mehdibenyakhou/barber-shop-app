import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PKPass } from "passkit-generator";
import { locales } from "@/i18n/routing";
import type { AppleWalletConfig } from "./config";
import type { PassContent } from "./pass-content";

const IMAGES = ["icon.png", "icon@2x.png", "icon@3x.png", "logo.png", "logo@2x.png"] as const;

/**
 * Signed .pkpass file for Apple Wallet. The serial number is the client file, so adding
 * the card again replaces the old one with the current stamps.
 */
export async function applePass(config: AppleWalletConfig, content: PassContent, origin: string): Promise<Buffer> {
  const images = await Promise.all(
    IMAGES.map(async (name) => [name, await readFile(join(process.cwd(), "public/wallet/apple", name))] as const),
  );
  const pass = new PKPass(
    Object.fromEntries(images),
    { wwdr: config.wwdr, signerCert: config.cert, signerKey: config.key, signerKeyPassphrase: config.keyPassphrase },
    {
      formatVersion: 1,
      passTypeIdentifier: config.passTypeId,
      teamIdentifier: config.teamId,
      serialNumber: content.clientId,
      organizationName: content.shopName,
      description: content.texts.fr.program,
      logoText: content.shopName,
      backgroundColor: "rgb(22, 20, 15)",
      foregroundColor: "rgb(244, 239, 230)",
      labelColor: "rgb(224, 189, 120)",
    },
  );
  pass.type = "storeCard";
  // Labels are keys: the phone shows the text of its own language (see localize below).
  pass.headerFields.push({ key: "stamps", label: "STAMPS", value: content.balance });
  pass.primaryFields.push({ key: "reward", label: "REWARD", value: "REWARD_TEXT" });
  pass.secondaryFields.push({ key: "client", label: "CLIENT", value: content.clientName });
  for (const locale of locales) {
    const t = content.texts[locale];
    pass.localize(locale, { STAMPS: t.stamps, REWARD: t.reward, REWARD_TEXT: t.rewardText, CLIENT: t.client });
  }
  pass.setBarcodes({
    message: `${origin}/fr/staff/clients/${content.clientId}`,
    format: "PKBarcodeFormatQR",
    messageEncoding: "iso-8859-1",
  });
  return pass.getAsBuffer();
}
