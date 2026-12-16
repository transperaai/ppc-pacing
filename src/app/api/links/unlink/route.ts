import { toRoute } from "@/server/route";
import { unlinkAccount } from "@/server/windsor/accounts";

export const POST = toRoute(unlinkAccount);
