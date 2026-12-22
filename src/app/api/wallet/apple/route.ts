import { connection, NextResponse, type NextRequest } from "next/server";
import { applePass } from "@/features/wallet/apple";
import { appleWalletConfig } from "@/features/wallet/config";
import { walletRequest } from "@/features/wallet/request";

/** "Add to Apple Wallet": downloads the client's signed card; the iPhone opens it in Wallet. */
export async function GET(request: NextRequest) {
  await connection(); // never prerender: the answer depends on the keys and on who asks
  const config = appleWalletConfig();
  if (!config) return new NextResponse(null, { status: 404 });
  const wallet = await walletRequest(request);
  if ("redirectTo" in wallet) return NextResponse.redirect(new URL(wallet.redirectTo!, request.url));
  try {
    const pass = await applePass(config, wallet.content, wallet.origin);
    return new NextResponse(new Uint8Array(pass), {
      headers: {
        "content-type": "application/vnd.apple.pkpass",
        "content-disposition": 'attachment; filename="loyalty.pkpass"',
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Apple Wallet card not created:", error instanceof Error ? error.message : "unknown error");
    return NextResponse.redirect(new URL(wallet.errorUrl, request.url));
  }
}
