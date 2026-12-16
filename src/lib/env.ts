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
  /** The app's own address, for links in Slack. Vercel sets VERCEL_URL on every deployment. */
  appUrl: () => process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000"),
  /** Vercel Cron sends this as a bearer token, so only the scheduler can start the 6:00 load. */
  cronSecret: () => process.env.CRON_SECRET || undefined,
  /** Live credentials for the connected tools. Only the HTTP layer reads them, and never in test mode. */
  connectorCredentials: () => ({
    hubspot: process.env.HUBSPOT_ACCESS_TOKEN || undefined,
    windsor: process.env.WINDSOR_API_KEY || undefined,
    slack: process.env.SLACK_BOT_TOKEN || undefined,
  }),
};
