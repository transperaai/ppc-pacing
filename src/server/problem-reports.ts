import { ROUTER_SEVERITY, type RouterAnswer } from "@/lib/alert-router";
import { env } from "@/lib/env";
import { cleanMessage, pageLabel, recentErrors, REPORT_MAX_LENGTH, reportCommand, reportWhen } from "@/lib/problem-report";
import { problemReport } from "@/lib/slack-messages";
import { router } from "./connectors";
import { guarded, jsonResponse } from "./guard";

// Report a problem (F-26, A13; ticket #23). Anyone signed in, from any page or the Slack
// link: the app saves the one line with who, when, which page, the version and the page's
// recent errors, gives back a REQ reference, and sends it to the alerts channel through
// the shared alert router. In test mode the router is answered by the app (nothing leaves).

export const reportProblem = guarded("problems.report", async (req, { user, deps }) => {
  const body = (await req.json().catch(() => ({}))) as { message?: unknown; pageUrl?: unknown; pageTitle?: unknown; recentErrors?: unknown; fromSlack?: unknown };
  const message = cleanMessage(body.message);
  if (!message) return jsonResponse({ error: `Say in one line what went wrong (up to ${REPORT_MAX_LENGTH} characters).` }, 400);
  const fromSlack = body.fromSlack === true;
  const pageUrl = typeof body.pageUrl === "string" && body.pageUrl.trim() ? body.pageUrl.trim().slice(0, 500) : `${env.appUrl()}/report`;
  const pageTitle = typeof body.pageTitle === "string" && body.pageTitle.trim() ? body.pageTitle.replace(/\s+/g, " ").trim().slice(0, 120) : null;
  const report = await deps.problemReports.add({
    userId: user.id,
    userName: user.name ?? user.email,
    pageUrl,
    pageTitle,
    message,
    version: env.version(),
    recentErrors: recentErrors(body.recentErrors, deps.now()),
    fromSlack,
  });
  // The agreed layout (Austin's Slack review, issue 61).
  const message_ = problemReport({
    userName: report.userName,
    page: fromSlack ? "the Slack link" : (pageTitle ?? pageLabel(report)),
    message: report.message,
    when: reportWhen(report.createdAt),
    errors: report.recentErrors.map((e) => e.message),
    pageLink: fromSlack ? null : pageUrl,
    healthLink: `${env.appUrl()}/system-health`,
  });
  let routerStatus = "not_sent";
  try {
    const res = await router.send(
      deps.outbound,
      {
        source: "app",
        test: await deps.testMode(),
        ref: report.ref,
        title: `${message_.title} · ${report.ref}`,
        layout: message_.layout,
        severity: ROUTER_SEVERITY.warn,
        link: fromSlack ? null : pageUrl,
        command: reportCommand(report.ref),
        mentions: [],
      },
      { purpose: `Report a problem: ${report.ref}` },
      { actorId: user.id },
    );
    routerStatus = (res.body as RouterAnswer | null)?.status ?? `answered ${res.status}`;
  } catch (e) {
    // Saved either way: the report is on System health even if the router can't be reached.
    deps.errors.report(e, { step: "report-problem:router", userId: user.id, input: { ref: report.ref } });
  }
  await deps.problemReports.setRouterStatus(report.id, routerStatus);
  const sent = routerStatus === "posted" || routerStatus === "duplicate" || routerStatus === "held";
  return jsonResponse(
    { ref: report.ref, routerStatus, message: sent ? `Thanks. Your reference is ${report.ref}.` : `Saved as ${report.ref}. The alerts channel couldn't be reached, so it's on System health for now.` },
    201,
  );
});
