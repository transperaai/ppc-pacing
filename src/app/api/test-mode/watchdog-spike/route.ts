import { toRoute } from "@/server/route";
import { watchdogSpike } from "@/server/watchdog-cut-off";

export const POST = toRoute(watchdogSpike);
