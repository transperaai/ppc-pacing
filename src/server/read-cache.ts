import type { Deps } from "./deps";

// Speed (17 Dec): one page view asked the database for the same things many times over.
// The layout and the page each looked up the signed-in user, and every store read Settings
// again to know whether test mode is on (about ten Settings reads a board view, each a
// round trip to Supabase). Within one page view these reads can't change, so each is asked
// once and shared. Only page renders use this (see pageDeps); API routes, schedules and the
// webhook still read everything fresh, because they write and then read back.

/** Ask once; later callers share the answer. A failure isn't kept, so the next caller asks again. */
export function once<T>(fn: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | null = null;
  return () => {
    if (!p) {
      p = fn();
      p.catch(() => {
        p = null;
      });
    }
    return p;
  };
}

/** Same, per set of arguments. */
export function onceByArgs<A extends unknown[], T>(fn: (...a: A) => Promise<T>): (...a: A) => Promise<T> {
  const seen = new Map<string, Promise<T>>();
  return (...a: A) => {
    const key = JSON.stringify(a);
    let p = seen.get(key);
    if (!p) {
      p = fn(...a);
      seen.set(key, p);
      p.catch(() => seen.delete(key));
    }
    return p;
  };
}

/** Each caller gets its own copy, so one part of the page sorting a list can't change another's. */
const copied =
  <A extends unknown[], T>(fn: (...a: A) => Promise<T>) =>
  async (...a: A): Promise<T> =>
    structuredClone(await fn(...a));

const shared = <A extends unknown[], T>(fn: (...a: A) => Promise<T>) => copied(onceByArgs(fn));

/**
 * The read-only lookups a page makes, asked once per page view. Writes are left as they are.
 * testMode and the Settings list are shared in supabaseDeps itself, because the stores read
 * test mode through their own handle.
 */
export function withReadCache(deps: Deps): Deps {
  return {
    ...deps,
    currentAuthUser: shared(deps.currentAuthUser),
    users: { ...deps.users, findByAuthUserId: shared(deps.users.findByAuthUserId), list: shared(deps.users.list) },
    clients: { ...deps.clients, list: shared(deps.clients.list) },
    deals: { ...deps.deals, list: shared(deps.deals.list) },
    linkedAccounts: { ...deps.linkedAccounts, list: shared(deps.linkedAccounts.list) },
    feeds: { ...deps.feeds, list: shared(deps.feeds.list) },
    alerts: { ...deps.alerts, list: shared(deps.alerts.list) },
    runs: { ...deps.runs, list: shared(deps.runs.list) },
    kpis: { ...deps.kpis, list: shared(deps.kpis.list) },
    testClock: { ...deps.testClock, get: shared(deps.testClock.get) },
    metrics: {
      ...deps.metrics,
      dailySpend: shared(deps.metrics.dailySpend),
      campaignSpend: shared(deps.metrics.campaignSpend),
      kpiFigures: shared(deps.metrics.kpiFigures),
      forClient: shared(deps.metrics.forClient),
      windowTotals: shared(deps.metrics.windowTotals),
    },
    budgetChanges: { ...deps.budgetChanges, list: shared(deps.budgetChanges.list) },
    budgetEdits: { ...deps.budgetEdits, list: shared(deps.budgetEdits.list), held: shared(deps.budgetEdits.held), lines: shared(deps.budgetEdits.lines) },
    extras: { ...deps.extras, list: shared(deps.extras.list) },
  };
}
