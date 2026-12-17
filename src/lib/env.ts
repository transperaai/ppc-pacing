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
  }),
};
