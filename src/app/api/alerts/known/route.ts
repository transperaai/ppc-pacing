import { markAlertKnown } from "@/server/alert-actions";
import { toRoute } from "@/server/route";

export const POST = toRoute(markAlertKnown);
