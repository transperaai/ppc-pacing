import { toRoute } from "@/server/route";
import { ignoreAccount } from "@/server/windsor/accounts";

export const POST = toRoute(ignoreAccount);
