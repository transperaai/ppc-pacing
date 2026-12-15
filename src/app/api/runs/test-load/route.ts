import { toRoute } from "@/server/route";
import { runTestLoad } from "@/server/runs/test-load";

export const POST = toRoute(runTestLoad);
