import { toRoute } from "@/server/route";
import { runKpiScenario } from "@/server/windsor/handlers";

export const POST = toRoute(runKpiScenario);
