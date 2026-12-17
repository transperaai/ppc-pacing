import { toRoute } from "@/server/route";
import { timeTravel } from "@/server/test-mode/flights";

export const POST = toRoute(timeTravel);
