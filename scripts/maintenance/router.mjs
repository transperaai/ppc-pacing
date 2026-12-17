// Send an alert through Aperitif's shared alert router from a script (ticket #24): the
// weekly checks, the smoke test, and the Claude maintenance task's own messages use this.
// Signed exactly like the app (src/server/outbound/http.ts, routerSignature).
//
//   ALERT_ROUTER_URL=… ALERT_ROUTER_SECRET=… node scripts/maintenance/router.mjs \
//     --ref MNT-12 --title "One line" --severity medium --command "/diagnose MNT-12" [--link https://…] [--test]
import { createHmac } from "node:crypto";
import { fileURLToPath } from "node:url";
import { arg } from "./lib.mjs";

export const BUILD_ID = "ppc-pacing";

export function routerSignature(secret, timestamp, method, url, body) {
  const u = new URL(url);
  return `v1=${createHmac("sha256", secret).update(`${timestamp}.${method}.${u.pathname}${u.search}.${body}`).digest("hex")}`;
}

/** One signed call to the router. Returns { status, body }. */
export async function routerCall({ url, secret, method = "POST", path, body, fetchImpl = fetch, now = Date.now() }) {
  if (!url || !secret) throw new Error("Set ALERT_ROUTER_URL and ALERT_ROUTER_SECRET.");
  const full = `${url.replace(/\/$/, "")}${path}`;
  const text = body === undefined ? "" : JSON.stringify(body);
  const timestamp = String(Math.floor(now / 1000));
  const res = await fetchImpl(full, {
    method,
    headers: {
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
  const res = await sendAlert({ url: process.env.ALERT_ROUTER_URL, secret: process.env.ALERT_ROUTER_SECRET }, alert);
  console.log(JSON.stringify(res));
  if (res.status >= 300) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => (console.error(e.message), process.exit(1)));
