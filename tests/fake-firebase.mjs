// Local stand-in for the parts of Google Identity Toolkit used by src/features/phone/firebase.ts.
// Nothing is sent: the right code is always 123456.
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const PREFIX = "/identitytoolkit.googleapis.com/v1/";
export const CODE = "123456";

export function fakeFirebase() {
  /** Numbers an SMS would have gone to, and accounts left at Google. */
  const sent = [];
  const accounts = new Set();
  const server = createServer(async (request, response) => {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const body = raw ? JSON.parse(raw) : {};
    const reply = (status, data) => response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    const refuse = (message) => reply(400, { error: { code: 400, message } });

    if (!request.headers["x-goog-api-key"]) return refuse("MISSING_API_KEY");
    switch (request.url?.replace(PREFIX, "")) {
      case "recaptchaParams":
        return reply(200, { recaptchaSiteKey: "fake-site-key" });
      case "accounts:sendVerificationCode":
        if (body.recaptchaToken !== "robot-check-passed") return refuse("CAPTCHA_CHECK_FAILED : explanation");
        sent.push(body.phoneNumber);
        return reply(200, { sessionInfo: `session ${body.phoneNumber}` });
      case "accounts:signInWithPhoneNumber": {
        if (body.code !== CODE) return refuse("INVALID_CODE");
        const phoneNumber = body.sessionInfo.replace("session ", "");
        accounts.add(phoneNumber);
        return reply(200, { phoneNumber, idToken: phoneNumber });
      }
      case "accounts:delete":
        accounts.delete(body.idToken);
        return reply(200, {});
      default:
        return reply(404, {});
    }
  });
  return { server, sent, accounts };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) fakeFirebase().server.listen(9099, "127.0.0.1");
