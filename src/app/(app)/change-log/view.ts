import { canSetAt, type Role } from "@/lib/auth/permissions";
import { formatWhen } from "@/lib/format";
import { describeChange } from "@/lib/settings/describe";
import type { ChangeEntry, ChangeSource } from "@/server/deps";
import type { ChangeView } from "./change-details";

const SOURCE_LABELS: Record<ChangeSource, string> = { app: "App", hubspot: "HubSpot", system: "System" };

/** A change as the View pop-up shows it (Change log and Settings' recent changes). */
export function changeView(e: ChangeEntry, all: Map<number, ChangeEntry>): ChangeView {
  const restoredBy = e.restoredById ? all.get(e.restoredById) : undefined;
  return {
    id: e.id,
    when: formatWhen(e.at),
    who: e.actorName,
    source: SOURCE_LABELS[e.source],
    what: e.subject,
    where: e.scopeLabel,
    action: e.action,
    before: describeChange(e, e.before),
    after: describeChange(e, e.after),
    reason: e.reason,
    restorable: e.kind === "setting" && !e.restoredById,
    hubspot: e.hubspotResult ?? null,
    restoredNote: e.restoredById ? `Restored${restoredBy ? ` by ${restoredBy.actorName} on ${formatWhen(restoredBy.at)}` : ""}` : null,
  };
}


/** Restore is offered to whoever may set that value: Admins for any setting, Editors for a client's own. */
export const canRestoreChange = (role: Role, e: ChangeEntry) => e.kind === "setting" && !!e.settingTarget && canSetAt(role, e.settingTarget.scope);
