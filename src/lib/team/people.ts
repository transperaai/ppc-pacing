import type { Client } from "../clients";

/** The first word of a name or an email's local part, lower case: "Sophie Lee" and "sophie.lee@…" both give "sophie". */
const firstWord = (s: string) => s.trim().toLowerCase().split(/[\s._@-]+/)[0] ?? "";

/**
 * Does HubSpot's Account Manager on a client name this person? HubSpot gives a name (often a first
 * name, such as "Sophie"), so it matches the person's full name, or their first name, or the first
 * part of their email when they haven't signed in yet and have no name.
 */
export function isTheirClient(person: { name: string | null; email: string }, am: string | null | undefined): boolean {
  if (!am?.trim()) return false;
  const a = am.trim().toLowerCase();
  if (person.name && person.name.trim().toLowerCase() === a) return true;
  const mine = firstWord(person.name ?? person.email);
  return mine.length > 1 && mine === firstWord(a);
}

/** The live clients (not ended or removed in HubSpot) whose AM is this person. */
export const clientsOf = (person: { name: string | null; email: string }, clients: readonly Client[]) =>
  clients.filter((c) => c.ppcStatus !== "ended" && !c.removedInHubspotAt && isTheirClient(person, c.accountManager));
