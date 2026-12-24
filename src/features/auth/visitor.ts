import { isIP } from "node:net";

/** The eight groups of an IPv6 address, or null when it ends with an IPv4 part. */
function ipv6Groups(ip: string): string[] | null {
  if (ip.includes(".")) return null;
  const [head = "", tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const missing = tail === undefined ? 0 : 8 - left.length - right.length;
  return [...left, ...Array<string>(missing).fill("0"), ...right].map((g) => parseInt(g, 16).toString(16));
}

/**
 * Who is counted for login limits: the IPv4 address, or the /64 network in IPv6, because one
 * connection owns a whole /64 and could change address at every try. Null on this very machine
 * (development and tests), "unknown" when no address is given.
 */
export function visitorKey(headers: Pick<Headers, "get">): string | null {
  // Vercel overwrites both headers, so a visitor cannot choose the address we read.
  const raw = headers.get("x-vercel-forwarded-for") ?? headers.get("x-forwarded-for") ?? "";
  const [first = ""] = raw.split(",");
  const ip = first.trim().replace(/^::ffff:(?=\d+\.)/i, "").replace(/%.*$/, "");
  const version = isIP(ip);
  if (version === 4) return ip.startsWith("127.") ? null : ip;
  if (version === 6) {
    if (ip === "::1") return null;
    const groups = ipv6Groups(ip);
    return groups ? `${groups.slice(0, 4).join(":")}::/64` : ip;
  }
  return "unknown";
}
