import type { Role } from "./auth/permissions";

/**
 * The Design kit page is a reference for building and QA. It exists on preview
 * deployments and local dev only, never in production, and only Admins see it.
 * VERCEL_ENV is "production", "preview" or "development" on Vercel; unset locally.
 */
export function designKitAvailable(vercelEnv: string | undefined, role: Role): boolean {
  return vercelEnv !== "production" && role === "admin";
}
