import { z } from "zod";
import { normaliseSlackId, SLACK_MEMBER_ID } from "@/lib/slack-link";
import { guarded, jsonResponse } from "../guard";

const body = z.object({ slackUserId: z.string().transform(normaliseSlackId).pipe(z.string().regex(SLACK_MEMBER_ID)) }).strict();

/**
 * Onboarding prompt (18 Dec, F-23): anyone signed in links their own Slack member ID,
 * so /pacing answers them and alerts tag them. Only their own row; nothing else changes.
 */
export const linkMySlack = guarded("profile.slack", async (req, { user, deps }) => {
  const parsed = body.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "That doesn't look like a Slack member ID. It starts with U and is about 11 letters and numbers, like U04ABCDE123." }, 400);
  const { slackUserId } = parsed.data;
  const taken = (await deps.users.list()).find((u) => u.id !== user.id && u.active && u.slackUserId === slackUserId);
  if (taken) return jsonResponse({ error: "That Slack member ID is already linked to someone else on the team. Check you copied your own, or ask an Admin." }, 409);
  const updated = await deps.users.update(user.id, { slackUserId });
  return jsonResponse({ slackUserId: updated.slackUserId });
});
