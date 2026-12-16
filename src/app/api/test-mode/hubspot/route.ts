import { toRoute } from "@/server/route";
import { portalAction } from "@/server/hubspot/handlers";

export const POST = toRoute(portalAction);
