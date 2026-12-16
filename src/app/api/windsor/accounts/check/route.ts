import { toRoute } from "@/server/route";
import { checkNow } from "@/server/windsor/accounts";

export const POST = toRoute(checkNow);
