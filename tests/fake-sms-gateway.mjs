// Local stand-in for the server of "SMS Gateway for Android", used by src/features/phone/gateway.ts.
// Nothing is sent. GET /sent?phone=… returns the last message for a number.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

/** @param {{ username: string, password: string }} account */
export function fakeSmsGateway({ username, password } = { username: "shop", password: "secret" }) {
  /** @type {{ phone: string, text: string }[]} */
  const sent = [];
  const expected = `Basic ${Buffer.from(`${username}:${password}`).toString("base64")}`;
  const server = createServer(async (request, response) => {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const reply = (status, data) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    const url = new URL(request.url ?? "/", "http://localhost");
    if (request.method === "GET" && url.pathname === "/sent") {
      return reply(200, sent.findLast((sms) => sms.phone === url.searchParams.get("phone")) ?? null);
    }
    if (request.method !== "POST" || url.pathname !== "/messages") return reply(404, {});
    if (request.headers.authorization !== expected) return reply(401, { error: "Unauthorized", message: "explanation" });
    const { phoneNumbers, textMessage, ttl } = JSON.parse(raw);
    if (!textMessage?.text || !(ttl > 0) || !phoneNumbers?.every((n) => /^\+\d{8,15}$/.test(n))) return reply(400, { error: "ValidationError" });
    for (const phone of phoneNumbers) sent.push({ phone, text: textMessage.text });
    return reply(202, { id: String(sent.length), state: "Pending" });
  });
  return { server, sent };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  fakeSmsGateway({ username: "e2e", password: "e2e-fake-secret" }).server.listen(9099, "127.0.0.1");
}
