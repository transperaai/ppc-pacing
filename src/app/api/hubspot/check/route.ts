import { toRoute } from "@/server/route";
import { checkNow } from "@/server/hubspot/handlers";

export const maxDuration = 60;
export const POST = toRoute(checkNow);
