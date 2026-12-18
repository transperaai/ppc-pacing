import { matchName as matchSlackName } from "@/lib/slack-commands";

// Ticket #21: the AI's queries take client and AM names as people type them, misspelt or
// not, matched exactly the way /pacing matches them (ticket #20's matcher). Two close
// names come back as "did you mean", never guessed.

export type NameMatch = { match: string } | { suggestions: string[] } | { none: true };

export function matchName(query: string, names: readonly string[]): NameMatch {
  const m = matchSlackName(query, [...new Set(names)].map((name) => ({ name, value: name })));
  if (m.kind === "match") return { match: m.value };
  if (m.kind === "ambiguous") return { suggestions: m.names };
  return { none: true };
}
