import { connection, NextResponse, type NextRequest } from "next/server";
import { googleWalletConfig } from "@/features/wallet/config";
import { googleSaveUrl } from "@/features/wallet/google";
import { walletRequest } from "@/features/wallet/request";

/** "Add to Google Wallet": prepares the client's card, then opens Google's save page. */
export async function GET(request: NextRequest) {
  await connection(); // never prerender: the answer depends on the keys and on who asks
  const config = googleWalletConfig();
  if (!config) return new NextResponse(null, { status: 404 });
  const wallet = await walletRequest(request);
  if ("redirectTo" in wallet) return NextResponse.redirect(new URL(wallet.redirectTo!, request.url));
  try {
    return NextResponse.redirect(await googleSaveUrl(config, wallet.content, wallet.origin));
  } catch (error) {
    console.error("Google Wallet card not created:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.redirect(new URL(wallet.errorUrl, request.url));
  }
}
