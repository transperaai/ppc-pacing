import { toRoute } from "@/server/route";
import { decideHeld } from "@/server/budget/hubspot-changes";

// Ticket #14: confirm a held HubSpot budget change, or keep the old value.
export const POST = toRoute(decideHeld);
