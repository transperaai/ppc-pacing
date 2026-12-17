import { toRoute } from "@/server/route";
import { reportProblem } from "@/server/problem-reports";

export const POST = toRoute(reportProblem);
