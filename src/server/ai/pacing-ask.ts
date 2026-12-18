import type { Deps } from "../deps";

// Placeholder for ticket #21 (AI wrapper and /pacing ask), which replaces this file whole.
// Ticket #20's Slack commands route `/pacing ask <question>` here, after acknowledging Slack,
// and send what this returns through the command's response_url.

export type PacingAskInput = { question: string; user: { id: string; name: string; role: string }; test: boolean };

export async function handlePacingAsk(_deps: Deps, _input: PacingAskInput): Promise<{ text: string }> {
  return { text: "`/pacing ask` is coming soon. Until then, try `/pacing`, `/pacing [client]` or `/pacing [AM]`." };
}
