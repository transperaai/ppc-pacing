import { toRoute } from "@/server/route";
import { updateUser } from "@/server/team/handlers";

export const PATCH = toRoute(updateUser);
