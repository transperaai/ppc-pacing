import { toRoute } from "@/server/route";
import { trySlackCommand } from "@/server/slack-commands";

// A refresh or an AI question can take a while.
export const maxDuration = 60;

export const POST = toRoute(trySlackCommand);
