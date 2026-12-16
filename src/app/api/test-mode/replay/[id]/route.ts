import { toRoute } from "@/server/route";
import { replayCall } from "@/server/test-mode/handlers";

export const POST = toRoute(replayCall);
