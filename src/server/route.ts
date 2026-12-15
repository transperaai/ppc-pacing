import { GUARDED, type GuardedHandler } from "./guard";
import type { Deps } from "./deps";

// Loaded at request time so tests can import route files without Supabase or Next's request scope.
const realDeps = async (): Promise<Deps> => (await import("./supabase-deps")).supabaseDeps();

type RouteContext = { params: Promise<Record<string, string>> };

/** Turn a guarded handler into a Next.js route export. The GUARDED tag is kept for the coverage test. */
export function toRoute(handler: GuardedHandler) {
  const route = async (req: Request, ctx?: RouteContext) => handler(req, await realDeps(), ctx ? await ctx.params : {});
  return Object.assign(route, { [GUARDED]: handler[GUARDED] });
}

/** Read-only routes that need the deps but no role. */
export function toReadRoute(fn: (deps: Deps) => Promise<Response>) {
  return async () => fn(await realDeps());
}
