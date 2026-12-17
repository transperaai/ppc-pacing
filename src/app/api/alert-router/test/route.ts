import { sendTestAlert } from "@/server/alert-router-test";
import { toRoute } from "@/server/route";

export const POST = toRoute(sendTestAlert);
