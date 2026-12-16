import { scheduledCheck } from "@/server/hubspot/handlers";

// Vercel calls this every 15 minutes (vercel.json) with the CRON_SECRET bearer token.
export const maxDuration = 60;
export const GET = async (req: Request) => scheduledCheck(req, await (await import("@/server/supabase-deps")).supabaseDeps());
