import { toRoute } from "@/server/route";
import { saveSetting } from "@/server/settings/handlers";

export const POST = toRoute(saveSetting);
