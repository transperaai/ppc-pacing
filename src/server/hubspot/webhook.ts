import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import type { Deps } from "../deps";
import { jsonResponse } from "../guard";
import { syncChanged } from "./sync";

// HubSpot's webhook (F-01): company and deal changes arrive here within seconds.
// Every request is checked against the app's client secret (signature v3) and refused
// if it is unsigned, wrongly signed or more than 5 minutes old. While test mode is on,
// real webhooks are acknowledged but not applied: the test world only changes from the
// fake portal, and the 15-minute check catches up once test mode is off.

export type HubspotEvent = {
  subscriptionType?: string;
  objectTypeId?: string;
  objectId?: number | string;
  fromObjectId?: number | string;
  toObjectId?: number | string;
  associationType?: string;
  primaryObjectId?: number | string;
  mergedObjectIds?: (number | string)[];
  newObjectId?: number | string;
};

const MAX_AGE_MS = 5 * 60 * 1000;

export function signatureV3(secret: string, method: string, uri: string, body: string, timestamp: string) {
  return createHmac("sha256", secret).update(`${method}${uri}${body}${timestamp}`).digest("base64");
}

export function verifySignature(o: { secret: string; method: string; uri: string; body: string; timestamp: string | null; signature: string | null; now: number }): boolean {
  if (!o.timestamp || !o.signature) return false;
  const ts = Number(o.timestamp);
  if (!Number.isFinite(ts) || Math.abs(o.now - ts) > MAX_AGE_MS) return false;
  const want = Buffer.from(signatureV3(o.secret, o.method, decodeURIComponent(o.uri), o.body, o.timestamp));
  const got = Buffer.from(o.signature);
  return want.length === got.length && timingSafeEqual(want, got);
}

const COMPANY = "0-2";
const DEAL = "0-3";

/** Which companies and deals a batch of events touches. */
export function affected(events: HubspotEvent[]): { companyIds: string[]; dealIds: string[] } {
  const companies = new Set<string>();
  const deals = new Set<string>();
  const id = (v: unknown) => (v === undefined || v === null ? null : String(v));
  for (const e of events) {
    const type = e.subscriptionType ?? "";
    const isCompany = type.startsWith("company.") || e.objectTypeId === COMPANY;
    const isDeal = type.startsWith("deal.") || e.objectTypeId === DEAL;
    if (type.endsWith(".merge")) {
      for (const v of [e.primaryObjectId, e.newObjectId, ...(e.mergedObjectIds ?? [])]) {
        const x = id(v);
        if (x) (isDeal ? deals : companies).add(x);
      }
      continue;
    }
    if (type.endsWith(".associationChange")) {
      const from = id(e.fromObjectId);
      const to = id(e.toObjectId);
      const toCompany = (e.associationType ?? "").toUpperCase().includes("TO_COMPANY");
      if (from) (isCompany ? companies : deals).add(from);
      if (to) (toCompany ? companies : deals).add(to);
      continue;
    }
    const x = id(e.objectId);
    if (!x) continue;
    if (isCompany) companies.add(x);
    else if (isDeal) deals.add(x);
  }
  return { companyIds: [...companies], dealIds: [...deals] };
}

export async function handleWebhook(req: Request, deps: Deps): Promise<Response> {
  const secret = env.hubspotClientSecret();
  const body = await req.text();
  if (!secret) return jsonResponse({ error: "HubSpot is not connected yet." }, 503);
  const ok = verifySignature({
    secret,
    method: req.method,
    uri: req.url,
    body,
    timestamp: req.headers.get("x-hubspot-request-timestamp"),
    signature: req.headers.get("x-hubspot-signature-v3"),
    now: Date.now(),
  });
  if (!ok) return jsonResponse({ error: "Signature check failed." }, 401);
  let events: HubspotEvent[];
  try {
    const parsed = JSON.parse(body) as unknown;
    events = (Array.isArray(parsed) ? parsed : [parsed]) as HubspotEvent[];
  } catch {
    return jsonResponse({ error: "Not JSON." }, 400);
  }
  if (await deps.testMode()) return jsonResponse({ ok: true, applied: false, note: "Test mode is on: real HubSpot changes wait for the 15-minute check after it is switched off." });
  const run = await syncChanged(deps, affected(events));
  // A failed run is already in Sentry and on System health; HubSpot retries on a 5xx.
  return jsonResponse({ ok: run.result === "succeeded", run: run.id }, run.result === "succeeded" ? 200 : 500);
}
