import { toReadRoute } from "@/server/route";
import { sessionStatus } from "@/server/auth/session";

export const dynamic = "force-dynamic";
export const GET = toReadRoute(sessionStatus);
