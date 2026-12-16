import { toRoute } from "@/server/route";
import { runLoadNow } from "@/server/windsor/handlers";

export const maxDuration = 300;
export const POST = toRoute(runLoadNow);
