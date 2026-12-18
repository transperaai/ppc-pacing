import { toRoute } from "@/server/route";
import { trySlackCommand } from "@/server/slack-commands";

export const POST = toRoute(trySlackCommand);
