import { toRoute } from "@/server/route";
import { reconcileNow } from "@/server/budget/reconcile";

export const maxDuration = 120;
export const POST = toRoute(reconcileNow);
