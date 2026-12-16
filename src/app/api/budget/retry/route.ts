import { toRoute } from "@/server/route";
import { retryBudgetEdit } from "@/server/budget/edit";

export const POST = toRoute(retryBudgetEdit);
