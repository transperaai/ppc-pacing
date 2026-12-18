import { after } from "next/server";
import { slackCommandRoute } from "@/server/slack-commands";

const deps = async () => (await import("@/server/supabase-deps")).supabaseDeps();

// Ticket #20: /pacing and /performance. Called by Slack, not a person: every request must carry
// the Aperitif Slack app's signature. Slow answers go out after the reply, through Next's after().
export const POST = slackCommandRoute(deps, (work) => after(work));
