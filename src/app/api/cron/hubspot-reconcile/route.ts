import { scheduledReconcile } from "@/server/budget/reconcile";

// Vercel Cron (vercel.json): 15:00 UTC every day = 2:00 in Melbourne in summer (1:00 in
// winter), the nightly reconcile (ticket #15, F-09). Only a request carrying CRON_SECRET gets through.
export const maxDuration = 120;

export async function GET(req: Request) {
  const deps = await (await import("@/server/supabase-deps")).supabaseDeps();
  return scheduledReconcile(req, deps);
}
