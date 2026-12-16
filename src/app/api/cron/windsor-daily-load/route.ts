import { cronDailyLoad } from "@/server/windsor/handlers";

// Vercel Cron (vercel.json): 19:00 UTC every day = 6:00 in Melbourne in summer, 5:00 in winter,
// so the figures are in before 7:00 all year. Only a request carrying CRON_SECRET gets through.
export const maxDuration = 300;

export async function GET(req: Request) {
  const deps = await (await import("@/server/supabase-deps")).supabaseDeps();
  return cronDailyLoad(req, deps);
}
