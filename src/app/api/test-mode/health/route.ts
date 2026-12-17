import { toRoute } from "@/server/route";
import { runHealthScenario } from "@/server/test-mode/health-scenarios";

export const maxDuration = 300;
export const POST = toRoute(runHealthScenario);
