import type { Client } from "@/lib/clients";
import { clientsOf } from "@/lib/team/people";
import type { AppUser } from "../deps";

/**
 * F-23: who Slack messages go to, from Team. The Slack summary and escalations (tickets #12, #14)
 * read these, so a change on Team shows from the next summary.
 */

/** Active people marked as escalation contacts, tagged by their Slack user when it's linked. */
export const escalationContacts = (users: readonly AppUser[]) => users.filter((u) => u.active && u.isEscalationContact);

/** One AM thread per active account manager, with the live clients HubSpot gives them. */
export function amThreads(users: readonly AppUser[], clients: readonly Client[]) {
  return users.filter((u) => u.active && u.isAccountManager).map((u) => ({ user: u, clients: clientsOf(u, clients) }));
}

/** How a person is tagged in Slack: their linked Slack user, or their name in plain text. */
export const slackTag = (u: Pick<AppUser, "slackUserId" | "name" | "email">) => (u.slackUserId ? `<@${u.slackUserId}>` : `@${u.name ?? u.email}`);
