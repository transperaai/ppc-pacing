import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Speed (17 Dec): a page seen in the last 30 seconds shows again at once when you go back to it
  // (the browser keeps it); any save in the app refreshes it, and it is fetched fresh after 30 seconds.
  experimental: { staleTimes: { dynamic: 30 } },
};

// A22: every deploy is tagged in Sentry with its git commit, so an error points at the exact release.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  release: { name: process.env.VERCEL_GIT_COMMIT_SHA },
  silent: !process.env.CI,
});
