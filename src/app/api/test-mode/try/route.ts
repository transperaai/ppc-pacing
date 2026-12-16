import { toRoute } from "@/server/route";
import { tryOutbound } from "@/server/test-mode/handlers";

export const POST = toRoute(tryOutbound);
