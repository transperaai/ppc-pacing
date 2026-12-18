import { toRoute } from "@/server/route";
import { runDailyChecksNow } from "@/server/maintenance/daily";

export const maxDuration = 300;
export const POST = toRoute(runDailyChecksNow);
