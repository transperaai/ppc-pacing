import { z } from "zod";
import { guarded, jsonResponse } from "../guard";
import { recordRun } from "./record-run";

/**
 * A practice load on fake data, so the runs record can be seen working before the
 * Windsor load exists (ticket #5). One fake row per seeded client channel, or none
 * when "empty" is asked for. Writes nothing but its run row. Test mode (ticket #3)
 * takes this over.
 */
export const TEST_LOAD_JOB = "Test load (fake Windsor data)";

const body = z.object({ response: z.enum(["normal", "empty"]) }).strict();

export const runTestLoad = guarded("jobs.runTest", async (req, { user, deps }) => {
  const parsed = body.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Choose a normal or empty response." }, 400);
  const accounts = (await deps.clients.list()).filter((c) => c.isTest).flatMap((c) => c.channels.map((ch) => `${c.id}:${ch}`));
  const run = await recordRun(
    deps,
    { name: TEST_LOAD_JOB, expectsRecords: accounts.length > 0, isTest: true, userId: user.id },
    async () => {
      const rows = parsed.data.response === "empty" ? [] : accounts.map((account) => ({ account, spend: 0 }));
      return { recordCount: rows.length };
    },
  );
  return jsonResponse(run, 201);
});
