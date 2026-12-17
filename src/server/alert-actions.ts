import { z } from "zod";
import { REMIND_DAYS, type RemindDays } from "@/lib/alerts";
import { agencyToday } from "@/lib/client-state";
import { addDays } from "@/lib/windsor-load";
import { guarded, jsonResponse } from "./guard";
import { routerClose } from "./windsor/no-data-alert";

// Mark known and Resolve (ticket #10, F-15). Editors and Admins, checked on the server.
// - Mark known needs a note and when to remind again (1, 3 or 7 days). The alert stays
//   open with the note and stops its morning repeats until then; on the first load on or
//   after that day, if it's still there, it comes back to Open and the AM is reminded
//   (from the 2nd reminder the escalation contacts too). Known never silences it for good.
// - Resolve closes it now, with who resolved it. If the issue is still there on the next
//   load, a new alert opens with a new reference.

const knownBody = z
  .object({
    id: z.number().int().positive(),
    note: z.string().trim().min(1, "Add a note: why it's known.").max(500),
    days: z.number().refine((d): d is RemindDays => (REMIND_DAYS as readonly number[]).includes(d), "Choose when to remind you again."),
  })
  .strict();
const resolveBody = z.object({ id: z.number().int().positive() }).strict();

export const markAlertKnown = guarded("alerts.write", async (req, { user, deps }) => {
  const parsed = knownBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: parsed.error.issues[0]?.message ?? "Check the form." }, 400);
  const alert = await deps.alerts.get(parsed.data.id);
  if (!alert) return jsonResponse({ error: "No such alert." }, 404);
  if (alert.status !== "open") return jsonResponse({ error: alert.status === "known" ? "It's already marked known." : "It's already closed." }, 409);
  const done = await deps.alerts.markKnown(alert.id, { note: parsed.data.note, by: user.name ?? user.email, remindOn: addDays(agencyToday(deps.now()), parsed.data.days) });
  if (!done) return jsonResponse({ error: "It changed while you were looking. Refresh and try again." }, 409);
  return jsonResponse(done, 200);
});

export const resolveAlert = guarded("alerts.write", async (req, { user, deps }) => {
  const parsed = resolveBody.safeParse(await req.json().catch(() => undefined));
  if (!parsed.success) return jsonResponse({ error: "Choose an alert." }, 400);
  const alert = await deps.alerts.get(parsed.data.id);
  if (!alert) return jsonResponse({ error: "No such alert." }, 404);
  if (alert.status === "closed") return jsonResponse({ error: "It's already closed." }, 409);
  const by = user.name ?? user.email;
  const done = await deps.alerts.closeById(alert.id, { reason: `Resolved by ${by}.`, by });
  if (!done) return jsonResponse({ error: "It changed while you were looking. Refresh and try again." }, 409);
  await routerClose(deps, done, user.id);
  return jsonResponse(done, 200);
});
