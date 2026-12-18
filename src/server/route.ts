import { GUARDED, type GuardedHandler } from "./guard";
import type { Deps } from "./deps";

// Loaded at request time so tests can import route files without Supabase or Next's request scope.
const realDeps = async (): Promise<Deps> => (await import("./supabase-deps")).supabaseDeps();

type RouteContext = { params: Promise<Record<string, string>> };

/** Turn a guarded handler into a Next.js route export. The GUARDED tag is kept for the coverage test. */
export function toRoute(handler: GuardedHandler) {
  const route = async (req: Request, ctx?: RouteContext) => {
    const t = performance.now();
    const res = await handler(req, await realDeps(), ctx ? await ctx.params : {});
    const ms = Math.round(performance.now() - t);
    if (process.env.VERCEL_ENV === "preview") console.log(`[speed] api ${req.method} ${new URL(req.url).pathname} ${res.status} ${ms}ms`);
    setTiming(res, ms);
    return res;
  };
  return Object.assign(route, { [GUARDED]: handler[GUARDED] });
}

/** Read-only routes that need the deps but no role. */
export function toReadRoute(fn: (deps: Deps) => Promise<Response>) {
  return async () => {
    const t = performance.now();
    const res = await fn(await realDeps());
    setTiming(res, Math.round(performance.now() - t));
    return res;
  };
}

/** Server-Timing: how long the server spent on a call, readable in the browser's network panel. Redirects can't take headers. */
function setTiming(res: Response, ms: number) {
  try {
    res.headers.set("server-timing", `app;dur=${ms}`);
  } catch {
    // An immutable response (a redirect): nothing to add.
  }
}
