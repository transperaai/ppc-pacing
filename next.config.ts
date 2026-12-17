import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Speed (17 Dec): a page seen in the last minute, or fetched ahead (menu pages, a hovered client or tab),
  // shows at once when clicked; any save in the app refreshes it. Kept for 1 and 3 minutes.
  experimental: { staleTimes: { dynamic: 60, static: 180 } },
};

// A22: every deploy is tagged in Sentry with its git commit, so an error points at the exact release.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  release: { name: process.env.VERCEL_GIT_COMMIT_SHA },
  silent: !process.env.CI,
});
