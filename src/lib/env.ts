// Server configuration. Values come from Vercel's environment settings, never from code (A19).
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

const list = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);

export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnonKey: () => required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
  /** Moves into the Settings table in ticket #2. Default aperitif.agency. */
  allowedSignInDomains: () => {
    const domains = list(process.env.ALLOWED_SIGN_IN_DOMAINS);
    return domains.length ? domains : ["aperitif.agency"];
  },
  /** Emails made Admin on their first sign-in, so the first Admin can get in. */
  bootstrapAdminEmails: () => list(process.env.BOOTSTRAP_ADMIN_EMAILS),
  /** The Performance Pipeline's id in Aperitif's HubSpot (Settings > Objects > Deals > Pipelines). */
  hubspotPipelineId: () => process.env.HUBSPOT_PERFORMANCE_PIPELINE_ID || undefined,
  /** Aperitif's HubSpot account (portal) ID, for "Open in HubSpot" links (issue 61). Without it there are no HubSpot links. */
  hubspotPortalId: () => process.env.HUBSPOT_PORTAL_ID || null,
  /** The HubSpot app's client secret: checks that a webhook really came from HubSpot. */
  hubspotClientSecret: () => process.env.HUBSPOT_CLIENT_SECRET || undefined,
  /** The app's own address, for links in Slack. Vercel sets VERCEL_URL on every deployment. */
  /** Links in Slack: APP_URL, else the stable production or branch address (a one-off deployment URL stops working at the next push), else this deployment. */
  appUrl: () => {
    if (process.env.APP_URL) return process.env.APP_URL;
    const host = (process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_BRANCH_URL) || process.env.VERCEL_URL;
    return host ? `https://${host}` : "http://localhost:3000";
  },
  /** Vercel Cron sends this as a bearer token with its scheduled calls (the 15-minute HubSpot check, the 6:00 Windsor load). */
  cronSecret: () => process.env.CRON_SECRET || undefined,
  /**
   * Aperitif's shared alert router (ticket #11), on Cloudflare: its address, e.g.
   * https://aperitif-alert-router.<account>.workers.dev. Its secret is ALERT_ROUTER_SECRET.
   */
  alertRouterUrl: () => (process.env.ALERT_ROUTER_URL || "https://alert-router.not-set.invalid").replace(/\/$/, ""),
  alertRouterConfigured: () => Boolean(process.env.ALERT_ROUTER_URL && process.env.ALERT_ROUTER_SECRET),
  /** Live credentials for the connected tools. Only the HTTP layer reads them, and never in test mode. */
  connectorCredentials: () => ({
    hubspot: process.env.HUBSPOT_ACCESS_TOKEN || undefined,
    windsor: process.env.WINDSOR_API_KEY || undefined,
    slack: process.env.SLACK_BOT_TOKEN || undefined,
    router: process.env.ALERT_ROUTER_SECRET || undefined,
    // OpenRouter's management key: only the emergency cut-off uses it, to disable the app's AI key (A17).
    openrouter: process.env.OPENROUTER_MANAGEMENT_KEY || undefined,
    // Ticket #21: the app's own AI key (OpenRouter key "ppc-pacing", capped at US$1.50 a day), for /pacing ask only.
    ai: process.env.OPENROUTER_API_KEY || undefined,
    // Ticket #24: fires the Claude maintenance task only; reads Sentry issues only.
    claude: process.env.CLAUDE_TASK_TOKEN || undefined,
    sentry: process.env.SENTRY_AUTH_TOKEN || undefined,
  }),
  /**
   * Ticket #20: the Aperitif Slack app's signing secret (api.slack.com/apps → Basic Information →
   * App Credentials). Every slash command Slack sends is checked against it.
   */
  slackSigningSecret: () => process.env.SLACK_SIGNING_SECRET || undefined,
  /** The hash of the app's own OpenRouter key (OpenRouter → Keys), so the cut-off can disable it. */
  openrouterKeyHash: () => process.env.OPENROUTER_KEY_HASH || undefined,
  /**
   * Who may switch the app back on after an emergency cut-off (the maintenance config's
   * switch_back_on_approver). Emails, comma-separated. Default Joe Romeo.
   */
  cutOffApprovers: () => {
    const emails = list(process.env.CUTOFF_APPROVER_EMAILS);
    return emails.length ? emails : ["joe@aperitif.agency"];
  },
  /** The deployed version, shown in reports and sent to Sentry. */
  version: () => (process.env.VERCEL_GIT_COMMIT_SHA ? process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : "local"),
  /**
   * The Claude maintenance task (ticket #24, maintenance kit): its API trigger's Fire URL
   * (https://api.anthropic.com/v1/claude_code/routines/trig_…/fire). The token is
   * CLAUDE_TASK_TOKEN, read only by the HTTP layer.
   */
  claudeTaskFireUrl: () => process.env.CLAUDE_TASK_FIRE_URL || "https://api.anthropic.com/v1/claude_code/routines/not-set/fire",
  claudeTaskConfigured: () => Boolean(process.env.CLAUDE_TASK_FIRE_URL && process.env.CLAUDE_TASK_TOKEN),
  /** Sentry's API, for the daily check's new issues: organisation and project slugs (token SENTRY_AUTH_TOKEN). */
  sentryOrg: () => process.env.SENTRY_ORG || undefined,
  sentryProject: () => process.env.SENTRY_PROJECT || "ppc-pacing",
  sentryApiConfigured: () => Boolean(process.env.SENTRY_ORG && process.env.SENTRY_AUTH_TOKEN),
  /** Whether Sentry is set up and the Vercel schedule's secret is set (Protections light). */
  sentryConfigured: () => Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN),
};
