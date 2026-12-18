// Linking a person's own Slack account (onboarding prompt, 18 Dec). Slack commands
// answer only people whose Slack member ID is on their Team row, and alerts tag them by it.

/** A Slack member ID: U… or W… then letters and digits. The Team page uses the same rule. */
export const SLACK_MEMBER_ID = /^[UW][A-Z0-9]{6,49}$/;

export const normaliseSlackId = (raw: string) => raw.trim().toUpperCase();

/** "Skip for now" is remembered in this browser for a week, then the prompt asks again. */
export const SLACK_PROMPT_SKIP_COOKIE = "slack_prompt_skipped";
export const SLACK_PROMPT_SKIP_DAYS = 7;

export const SLACK_PROMPT_PATH = "/welcome/slack";

/** Whether to send this person to the prompt before the app: no Slack ID and not skipped lately. */
export function needsSlackPrompt(user: { slackUserId: string | null }, skipCookie: string | undefined): boolean {
  return !user.slackUserId && !skipCookie;
}
