import { cronDailyChecks } from "@/server/maintenance/daily";

// Vercel Cron (vercel.json): 20:00 UTC every day = 7:00 in Melbourne in summer (6:00 in
// winter, still after the morning load), the daily maintenance checks (ticket #24, F-25).
// Only a request carrying CRON_SECRET gets through.
export const maxDuration = 120;

export async function GET(req: Request) {
  const deps = await (await import("@/server/supabase-deps")).supabaseDeps();
  return cronDailyChecks(req, deps);
}
