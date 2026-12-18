// Speed review (17 Dec): on preview deployments only, log how long each Supabase call takes, so a
// slow page or button can be traced to its database round trips in Vercel's runtime logs.
const ON = process.env.VERCEL_ENV === "preview" || process.env.SPEED_LOG === "1";

export const timedFetch: typeof fetch = async (input, init) => {
  if (!ON) return fetch(input, init);
  const t = performance.now();
  try {
    return await fetch(input, init);
  } finally {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    console.log(`[speed] db ${(init?.method ?? "GET").padEnd(5)} ${url.pathname}${url.search.slice(0, 80)} ${Math.round(performance.now() - t)}ms`);
  }
};
