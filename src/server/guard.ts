import { can, type Action } from "@/lib/auth/permissions";
import type { AppUser, Deps } from "./deps";

export const GUARDED = Symbol.for("ppc-pacing.guarded-action");
/** Endpoints called by another system, not a person: they check a signature or secret instead of a role. */
export const SIGNED = Symbol.for("ppc-pacing.signed-endpoint");

/** Mark a machine-to-machine endpoint (HubSpot webhook, Vercel schedule) with what it checks. */
export function signed<T extends (...a: never[]) => unknown>(check: string, fn: T): T & { [SIGNED]: string } {
  return Object.assign(fn, { [SIGNED]: check });
}

export type Params = Record<string, string>;
export type Handler = (req: Request, ctx: { user: AppUser; deps: Deps; params: Params }) => Promise<Response>;
export type GuardedHandler = ((req: Request, deps: Deps, params?: Params) => Promise<Response>) & {
  [GUARDED]: Action;
};

export const jsonResponse = (body: unknown, status = 200) => Response.json(body, { status });

/** The signed-in, active app user, or null. Used by every guarded handler and by the proxy. */
export async function resolveActiveUser(deps: Deps): Promise<AppUser | null> {
  const authUser = await deps.currentAuthUser();
  if (!authUser) return null;
  const user = await deps.users.findByAuthUserId(authUser.id);
  return user && user.active ? user : null;
}

/**
 * Wrap a write handler so the role is checked on the server before it runs.
 * 401 when not signed in or deactivated; 403 when the role does not allow the action.
 */
export function guarded(action: Action, handler: Handler): GuardedHandler {
  const fn = async (req: Request, deps: Deps, params: Params = {}) => {
    const user = await resolveActiveUser(deps);
    if (!user) return jsonResponse({ error: "Sign in again." }, 401);
    if (!can(user.role, action)) return jsonResponse({ error: "Your role does not allow this." }, 403);
    return handler(req, { user, deps, params });
  };
  return Object.assign(fn, { [GUARDED]: action });
}
