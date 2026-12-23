// Local stand-in for Google's sign-in, for the end-to-end tests. It checks what the real one checks:
// the return address, the one-time code, the client secret and PKCE.
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 9098);
const codes = new Map();
const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

createServer(async (request, response) => {
  const url = new URL(request.url, `http://127.0.0.1:${PORT}`);
  if (url.pathname === "/authorize") {
    const hidden = [...url.searchParams].map(([k, v]) => `<input type="hidden" name="${escape(k)}" value="${escape(v)}">`).join("");
    response.setHeader("content-type", "text/html; charset=utf-8");
    return response.end(`<title>Fake Google</title><form action="/choose">${hidden}
      <input name="sub" aria-label="sub"><input name="email" aria-label="email"><input name="name" aria-label="name"><input name="hd" aria-label="hd">
      <button name="answer" value="ok">Allow</button><button name="answer" value="no">Cancel</button></form>`);
  }
  if (url.pathname === "/choose") {
    const q = Object.fromEntries(url.searchParams);
    const back = new URL(q.redirect_uri);
    back.searchParams.set("state", q.state);
    if (q.answer === "ok") {
      const code = randomUUID();
      codes.set(code, q);
      back.searchParams.set("code", code);
    } else back.searchParams.set("error", "access_denied");
    response.writeHead(302, { location: back.toString() });
    return response.end();
  }
  if (url.pathname === "/token") {
    let body = "";
    for await (const chunk of request) body += chunk;
    const form = Object.fromEntries(new URLSearchParams(body));
    const asked = codes.get(form.code);
    codes.delete(form.code);
    const challenge = createHash("sha256").update(form.code_verifier ?? "").digest("base64url");
    response.setHeader("content-type", "application/json");
    if (!asked || asked.redirect_uri !== form.redirect_uri || asked.code_challenge !== challenge || !form.client_secret) {
      response.statusCode = 400;
      return response.end(JSON.stringify({ error: "invalid_grant" }));
    }
    const claims = {
      iss: "https://accounts.google.com", aud: asked.client_id, exp: Math.floor(Date.now() / 1000) + 3600,
      nonce: asked.nonce, sub: asked.sub, email: asked.email, email_verified: true, name: asked.name,
      ...(asked.hd ? { hd: asked.hd } : {}),
    };
    const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    return response.end(JSON.stringify({ id_token: `${part({ alg: "none" })}.${part(claims)}.fake` }));
  }
  response.end("fake google");
}).listen(PORT, "127.0.0.1");
