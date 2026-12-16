import { toRoute } from "@/server/route";
import { setMute } from "@/server/hubspot/handlers";

export const POST = toRoute(setMute);
