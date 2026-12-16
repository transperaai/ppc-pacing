import { z } from "zod";
import { seededWindsorAccount } from "@/lib/test-mode/fake-windsor";
import { SEED_SPEND_FROM, SEED_SPEND_TO } from "@/lib/test-mode/seed";
import { WINDSOR_CONNECTORS } from "@/lib/windsor";
import { windsor } from "../connectors";
import type { Deps, Run } from "../deps";
import { guarded, jsonResponse } from "../guard";
import type { OutboundCall } from "../outbound/http";
import { recordRun } from "./record-run";

/**
 * The practice Windsor load (ticket #2's test load, now part of test mode). It runs
 * the same path a real load will: one Windsor call per connector for the clients'
 * accounts, through the HTTP layer, recorded in the runs table. It only runs in test
 * mode, so the answers are always the saved fake responses (or an empty one on
 * request). The real Windsor load, with its data checks, is ticket #5.
 */
export const TEST_LOAD_JOB = "Test load (fake Windsor data)";

const body = z.object({ response: z.enum(["normal", "empty"]) }).strict();

const accountsLoaded = (data: unknown) =>
  new Set(
    (Array.isArray((data as { data?: unknown })?.data) ? (data as { data: { account_id?: string }[] }).data : [])
      .map((r) => r.account_id)
      .filter(Boolean),
  ).size;

export async function windsorTestLoad(
  deps: Deps,
  o: { response: "normal" | "empty"; userId: string | null; replay?: OutboundCall },
): Promise<Run> {
  if (o.replay) {
    const replay = o.replay;
    return recordRun(deps, { name: `${TEST_LOAD_JOB}: replay of call #${replay.id}`, expectsRecords: true, isTest: true, userId: o.userId }, async () => {
      const res = await deps.outbound.call(
        { service: "windsor", method: "GET", url: replay.url, purpose: replay.purpose.replace(/^Replay of call #\d+: /, "") },
        { actorId: o.userId, replay },
      );
      return { recordCount: accountsLoaded(res.body) };
    });
  }

  const byConnector = new Map<string, string[]>();
  for (const c of await deps.clients.list()) {
    for (const ch of c.channels) {
      const connector = WINDSOR_CONNECTORS[ch];
      byConnector.set(connector, [...(byConnector.get(connector) ?? []), seededWindsorAccount(c.id, ch) ?? `${c.id}:${ch}`]);
    }
  }
  const expected = [...byConnector.values()].reduce((s, a) => s + a.length, 0);
  return recordRun(deps, { name: TEST_LOAD_JOB, expectsRecords: expected > 0, isTest: true, userId: o.userId }, async () => {
    let loaded = 0;
    for (const [connector, accounts] of byConnector) {
      const res = await windsor.fetch(
        deps.outbound,
        { connector, accounts, dateFrom: SEED_SPEND_FROM, dateTo: SEED_SPEND_TO, fakeVariant: o.response },
        { actorId: o.userId },
      );
      loaded += accountsLoaded(res.body);
    }
    return { recordCount: loaded };
  });
}

export const runTestLoad = guarded("jobs.runTest", async (req, { user, deps }) => {
  const parsed = body.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Choose a normal or empty response." }, 400);
  if (!(await deps.testMode())) return jsonResponse({ error: "Switch test mode on first. The practice load only runs on fake data." }, 409);
  const run = await windsorTestLoad(deps, { response: parsed.data.response, userId: user.id });
  return jsonResponse(run, 201);
});
