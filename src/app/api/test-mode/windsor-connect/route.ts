import { toRoute } from "@/server/route";
import { connectTestAccount } from "@/server/windsor/accounts";

export const POST = toRoute(connectTestAccount);
