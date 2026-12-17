import type { AlertStatus, Deps } from "@/server/deps";

/** Ticket #5–#7's checks are about the No data alert; ticket #10's engine raises other types on the same loads. */
export const noDataAlerts = async (deps: Pick<Deps, "alerts">, filter: { status?: AlertStatus } = {}) =>
  (await deps.alerts.list(filter)).filter((a) => a.type === "no_data");
