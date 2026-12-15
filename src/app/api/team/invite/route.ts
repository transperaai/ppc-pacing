import { toRoute } from "@/server/route";
import { inviteUser } from "@/server/team/handlers";

export const POST = toRoute(inviteUser);
