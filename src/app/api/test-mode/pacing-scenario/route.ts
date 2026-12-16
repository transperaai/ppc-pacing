import { toRoute } from "@/server/route";
import { runPacingScenario } from "@/server/windsor/handlers";

export const POST = toRoute(runPacingScenario);
