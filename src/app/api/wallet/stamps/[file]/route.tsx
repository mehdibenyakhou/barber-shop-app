import { ImageResponse } from "next/og";
import { HEIGHT, parseStamps, stampsSvg, WIDTH } from "@/features/wallet/stamps-image";

/** Picture of the stamps for Google Wallet. Public, as Google downloads it: it says nothing about the client. */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const card = parseStamps((await params).file);
  if (!card) return new Response(null, { status: 404 });
  const svg = Buffer.from(stampsSvg(card.stamps, card.required)).toString("base64");
  return new ImageResponse(
    // eslint-disable-next-line @next/next/no-img-element -- drawn on the server, not shown in a page
    <img src={`data:image/svg+xml;base64,${svg}`} width={WIDTH} height={HEIGHT} alt="" />,
    { width: WIDTH, height: HEIGHT, headers: { "cache-control": "public, max-age=31536000, immutable" } },
  );
}
