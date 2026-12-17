import { cronSlackSummary } from "@/server/slack-summary";

// Vercel Cron (vercel.json): every 15 minutes. Posts the 9:00 summary once the summary time
// (Settings → Slack) has come on a weekday in Melbourne; the date key stops a second post.
export const maxDuration = 120;

export async function GET(req: Request) {
  const deps = await (await import("@/server/supabase-deps")).supabaseDeps();
  return cronSlackSummary(req, deps);
}
