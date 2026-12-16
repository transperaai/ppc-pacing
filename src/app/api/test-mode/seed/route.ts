import { toRoute } from "@/server/route";
import { resetSeed } from "@/server/test-mode/handlers";

export const POST = toRoute(resetSeed);
