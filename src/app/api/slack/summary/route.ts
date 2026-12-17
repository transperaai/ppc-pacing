import { postSummaryNow } from "@/server/slack-summary";
import { toRoute } from "@/server/route";

export const POST = toRoute(postSummaryNow);
