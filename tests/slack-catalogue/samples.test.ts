// The Slack message review: every captured sample posts to the test channel, numbered, with
// replies under their parent; only Admins can send them; seed tags never reach a real person.
import { describe, expect, it } from "vitest";
import { SLACK_SAMPLES, postSlackSamples, sampleText } from "@/server/slack-samples";
import { memoryDeps } from "../support/memory-deps";

const post = (body: unknown = {}) => new Request("http://test/api/slack/samples", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

async function world(role: "admin" | "viewer") {
  const deps = memoryDeps({ testMode: true });
  const u = await deps.users.update(deps.seed({ email: "joe@aperitif.agency", role }).id, { name: "Joe" });
  deps.signInAs(u);
  return deps;
}

describe("Slack message review samples", () => {
  it("has one numbered sample of each message, in order, each with text and a trigger", () => {
    expect(SLACK_SAMPLES.map((s) => s.n)).toEqual(SLACK_SAMPLES.map((_, i) => i + 1));
    for (const s of SLACK_SAMPLES) {
      expect(s.text.trim().length, s.name).toBeGreaterThan(20);
      expect(s.trigger.length, s.name).toBeGreaterThan(10);
      if (s.thread) expect(s.thread, s.name).toBeLessThan(s.n);
    }
  });

  it("points links at this deployment and shows seed Slack IDs as plain names", () => {
    const t = sampleText("<@USHRISHTI> <http://localhost:3000/clients/1|Open> https://app.test/x <@U12345REAL>", "https://ppc.example");
    expect(t).toBe("@Shrishti <https://ppc.example/clients/1|Open> https://ppc.example/x <@U12345REAL>");
  });

  it("posts every sample to the test channel only, replies under their parent, and reports how many went", async () => {
    const deps = await world("admin");
    const res = await postSlackSamples(post(), deps);
    expect(res.status).toBe(201);
    const calls = (await deps.outboundLog.list({ service: "router", limit: 500 })).reverse();
    const bodies = calls.map((c) => c.requestBody as { text: string; test: boolean; threadTs?: string });
    expect(bodies.every((b) => b.test === true)).toBe(true);
    expect(calls.every((c) => c.url.endsWith("/v1/messages"))).toBe(true);
    // An intro, then a label and the sample for each, and a reply showing each private escalation message.
    const dms = SLACK_SAMPLES.filter((s) => s.dm).length;
    expect(dms).toBe(2);
    expect(bodies).toHaveLength(1 + SLACK_SAMPLES.length * 2 + dms);
    const threaded = SLACK_SAMPLES.filter((s) => s.thread).length;
    expect(bodies.filter((b) => b.threadTs).length).toBe(threaded * 2 + dms);
    const dm = bodies.find((b) => b.text.startsWith("🧪 _Private message to"))!;
    expect(dm.text).toMatch(/^🧪 _Private message to @Joe:_\n🚨 \*Escalated to you:\*/);
    expect((await res.json()).message).toContain(`Posted ${SLACK_SAMPLES.length} of ${SLACK_SAMPLES.length}`);
  });

  it("can send just some samples by number", async () => {
    const deps = await world("admin");
    const res = await postSlackSamples(post({ only: [1, 8] }), deps);
    expect((await res.json()).posted).toEqual([1, 8]);
  });

  it("only Admins can send them", async () => {
    const deps = await world("viewer");
    expect((await postSlackSamples(post(), deps)).status).toBe(403);
  });
});
