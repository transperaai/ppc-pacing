import * as Sentry from "@sentry/nextjs";
import { maskInput } from "@/lib/mask";
import type { ErrorReporter } from "./deps";

/** Error records go to Sentry with step, user, version and masked input (A7). */
export const sentryReporter: ErrorReporter = {
  report(error, ctx) {
    Sentry.withScope((scope) => {
      scope.setTag("step", ctx.step);
      scope.setTag("version", process.env.VERCEL_GIT_COMMIT_SHA ?? "local");
      if (ctx.userId) scope.setUser({ id: ctx.userId });
      if (ctx.input !== undefined) scope.setContext("input", { masked: maskInput(ctx.input) });
      Sentry.captureException(error);
    });
  },
};
