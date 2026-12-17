// Send an alert through Aperitif's shared alert router from a script (ticket #24): the
// weekly checks, the smoke test, and the Claude maintenance task's own messages use this.
// Two ways in: inside GitHub Actions (permissions: id-token: write) it uses GitHub's own
// identity token, so no router secret is kept in GitHub; anywhere else it signs with
// ALERT_ROUTER_SECRET exactly like the app (src/server/outbound/http.ts, routerSignature).
//
//   node scripts/maintenance/router.mjs \
//     --ref MNT-12 --title "One line" --severity medium --command "/diagnose MNT-12" [--link https://…] [--test]
import { createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";
import { arg } from "./lib.mjs";

export const BUILD_ID = "ppc-pacing";
export const ROUTER_URL = "https://aperitif-alert-router.austin-5cc.workers.dev";
export const ROUTER_AUDIENCE = "aperitif-alert-router";

/** GitHub Actions' identity token for the router (needs permissions: id-token: write). */
export async function githubIdToken(env = process.env, fetchImpl = fetch) {
  const url = env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const token = env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!url || !token) return null;
  const res = await fetchImpl(`${url}${url.includes("?") ? "&" : "?"}audience=${encodeURIComponent(ROUTER_AUDIENCE)}`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`GitHub wouldn't give an identity token (${res.status}). Does the workflow have permissions: id-token: write?`);
  return (await res.json()).value;
}

/** How a script reaches the router: the secret if one is set, otherwise GitHub's identity token. */
export async function routerAuth(env = process.env, fetchImpl = fetch) {
  const url = env.ALERT_ROUTER_URL || ROUTER_URL;
  if (env.ALERT_ROUTER_SECRET) return { url, secret: env.ALERT_ROUTER_SECRET };
  const bearer = await githubIdToken(env, fetchImpl);
  if (bearer) return { url, bearer };
  throw new Error("Set ALERT_ROUTER_SECRET, or run inside GitHub Actions with permissions: id-token: write.");
}

export function routerSignature(secret, timestamp, method, url, body) {
  const u = new URL(url);
  return `v1=${createHmac("sha256", secret).update(`${timestamp}.${method}.${u.pathname}${u.search}.${body}`).digest("hex")}`;
}

/** One signed call to the router. Returns { status, body }. */
export async function routerCall({ url, secret, bearer, method = "POST", path, body, fetchImpl = fetch, now = Date.now() }) {
  if (!url || !(secret || bearer)) throw new Error("Give the router URL and either ALERT_ROUTER_SECRET or GitHub's identity token.");
  const full = `${url.replace(/\/$/, "")}${path}`;
  const text = body === undefined ? "" : JSON.stringify(body);
  const timestamp = String(Math.floor(now / 1000));
  const res = await fetchImpl(full, {
    method,
    headers: bearer
      ? { "content-type": "application/json", "x-aperitif-build": BUILD_ID, authorization: `Bearer ${bearer}` }
      : {
          "content-type": "application/json",
          "x-aperitif-build": BUILD_ID,
          "x-aperitif-timestamp": timestamp,
          "x-aperitif-signature": routerSignature(secret, timestamp, method, full, text),
        },
    body: method === "GET" ? undefined : text,
  });
  const raw = await res.text();
  let parsed = raw;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // keep the text
  }
  return { status: res.status, body: parsed };
}

export const sendAlert = (o, alert) => routerCall({ ...o, path: "/v1/alerts", body: { source: "scheduled-check", mentions: [], ...alert } });

async function main() {
  const alert = {
    ref: arg("ref"),
    title: arg("title"),
    severity: arg("severity", "low"),
    command: arg("command"),
    link: arg("link"),
    test: arg("test", false) === true,
    claudeCode: arg("claude-code", false) === true,
    source: arg("source", "scheduled-check"),
  };
  if (!alert.ref || !alert.title) throw new Error("Give --ref and --title.");
  const res = await sendAlert(await routerAuth(), alert);
  console.log(JSON.stringify(res));
  if (res.status >= 300) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => (console.error(e.message), process.exit(1)));
