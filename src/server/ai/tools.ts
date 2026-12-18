import { CHANNEL_LABELS } from "@/lib/clients";
import { env } from "@/lib/env";
import { formatDay } from "@/lib/format";
import { chipsOf } from "@/lib/kpi-view";
import { matchName } from "@/lib/ai/names";
import { formatVariance } from "@/lib/pacing";
import type { Deps } from "../deps";
import { kpiWorld, type KpiWorld } from "../kpis";
import { pacingWorld, type PacingWorld } from "../pacing";

// Ticket #21: the only things the AI can do. A fixed set of read-only queries over the
// same figures the board and the client page show (pacingWorld, kpiWorld, the Alerts
// log). No SQL of its own, nothing that writes, no Windsor or HubSpot call. Names are
// matched allowing for misspellings; two close names come back as "did you mean".

export type ToolSpec = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };

const scopeProps = {
  client: { type: "string", description: "A client's name as the person wrote it (misspellings are fine). Leave out for every client." },
  account_manager: { type: "string", description: "An account manager's first name (misspellings are fine). Leave out for every AM." },
};

export const TOOLS: ToolSpec[] = [
  {
    type: "function",
    function: {
      name: "list_clients",
      description: "The clients being paced this month: name, account manager, size band, client total budget a month and overall pacing status.",
      parameters: { type: "object", properties: { account_manager: scopeProps.account_manager }, additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "pacing",
      description:
        "This month's pacing per client channel, exactly as the pacing board shows it: status, monthly budget, spend to date, expected spend to date, variance, month-end forecast, spend a day now and needed. Filter by client, account manager and status. 'overspending' means Over or Critical over; 'underspending' means Under or Critical under.",
      parameters: {
        type: "object",
        properties: {
          ...scopeProps,
          status: { type: "string", enum: ["any", "overspending", "underspending", "critical", "off_pace", "on_track"], description: "Which channels to return. Default any." },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "kpis",
      description: "A client's KPIs against their targets (or 4-week average when there's no target), per channel, as the board shows them, with which are on alert.",
      parameters: { type: "object", properties: { client: { ...scopeProps.client, description: "The client's name (misspellings are fine)." } }, required: ["client"], additionalProperties: false },
    },
  },
  {
    type: "function",
    function: {
      name: "open_alerts",
      description: "Open and known alerts from the Alerts log: reference, client, channel, title, severity, status and since when.",
      parameters: { type: "object", properties: scopeProps, additionalProperties: false },
    },
  },
];

export const TOOL_NAMES = TOOLS.map((t) => t.function.name);

const money = (n: number | null | undefined) => (n === null || n === undefined ? null : `$${n.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const share = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 1000) / 10}%` : null);

/** What one run has read so far, so a second query in the same run reads the same figures. */
export type ToolContext = { deps: Deps; world?: PacingWorld; kpis?: KpiWorld };

async function world(ctx: ToolContext) {
  ctx.world ??= await pacingWorld(ctx.deps);
  return ctx.world;
}

type Scope = { clientIds: Set<string> | null; note?: string; error?: string };

/** Turn the names the AI passed into the clients they mean, or a "did you mean". */
function resolveScope(w: PacingWorld, args: { client?: unknown; account_manager?: unknown }): Scope {
  let ids: Set<string> | null = null;
  const clientQ = typeof args.client === "string" && args.client.trim() ? args.client.trim() : null;
  const amQ = typeof args.account_manager === "string" && args.account_manager.trim() ? args.account_manager.trim() : null;
  if (clientQ) {
    const m = matchName(clientQ, w.clients.map((c) => c.client.name));
    if ("none" in m) return { clientIds: null, error: `No client being paced is called "${clientQ}".` };
    if ("suggestions" in m) return { clientIds: null, error: `"${clientQ}" could be ${m.suggestions.join(" or ")}. Ask the person which one they mean.` };
    ids = new Set(w.clients.filter((c) => c.client.name === m.match).map((c) => c.client.id));
  }
  if (amQ) {
    const ams = w.clients.map((c) => c.client.accountManager).filter((a): a is string => !!a);
    const m = matchName(amQ, ams);
    if ("none" in m) return { clientIds: null, error: `No account manager called "${amQ}" has clients being paced.` };
    if ("suggestions" in m) return { clientIds: null, error: `"${amQ}" could be ${m.suggestions.join(" or ")}. Ask the person which one they mean.` };
    const mine = new Set(w.clients.filter((c) => c.client.accountManager === m.match).map((c) => c.client.id));
    ids = ids ? new Set([...ids].filter((id) => mine.has(id))) : mine;
  }
  return { clientIds: ids };
}

const link = (clientId?: string) => (clientId ? `${env.appUrl()}/clients/${clientId}` : env.appUrl());

const STATUS_FILTERS: Record<string, (s: string | null) => boolean> = {
  any: () => true,
  overspending: (s) => s === "over" || s === "critical_over",
  underspending: (s) => s === "under" || s === "critical_under",
  critical: (s) => s === "critical_over" || s === "critical_under",
  off_pace: (s) => !!s && s !== "on_track",
  on_track: (s) => s === "on_track",
};

/** Run one of the AI's queries. Anything not on the list is refused. */
export async function runTool(ctx: ToolContext, name: string, rawArgs: unknown): Promise<unknown> {
  const args = (rawArgs && typeof rawArgs === "object" ? rawArgs : {}) as Record<string, unknown>;
  if (!TOOL_NAMES.includes(name)) return { error: `There is no query called ${name}. Use only: ${TOOL_NAMES.join(", ")}.` };
  const w = await world(ctx);
  const scope = resolveScope(w, args);
  if (scope.error) return { error: scope.error };
  const inScope = w.clients.filter((c) => !scope.clientIds || scope.clientIds.has(c.client.id));
  // "14 Dec": a date is never a figure the check looks at.
  const figuresTo = w.dataTo ? formatDay(`${w.dataTo}T12:00:00Z`) : null;

  if (name === "list_clients") {
    return {
      figures_to: figuresTo,
      count: inScope.length,
      clients: inScope.map((c) => ({
        client: c.client.name,
        account_manager: c.client.accountManager ?? null,
        size_band: c.client.sizeBand,
        client_total_budget_a_month: money(c.client.totalBudget),
        overall_status: c.overall.label,
        link: link(c.client.id),
      })),
    };
  }

  if (name === "pacing") {
    const filter = STATUS_FILTERS[typeof args.status === "string" && args.status in STATUS_FILTERS ? args.status : "any"];
    const rows = inScope.flatMap((c) =>
      c.channels
        .filter((ch) => filter(ch.pace.status))
        .map((ch) => {
          const p = ch.pace.pacing;
          return {
            client: c.client.name,
            channel: CHANNEL_LABELS[ch.deal.channel!],
            account_manager: c.client.accountManager ?? null,
            status: ch.pace.label,
            monthly_budget: money(p?.budget ?? ch.deal.monthlyBudget ?? null),
            spent_to_date: money(p?.spent),
            expected_to_date: money(p?.expected),
            ahead_of_plan_by: p ? money(p.aheadBy) : null,
            variance: p ? formatVariance(p.variance) : null,
            month_end_forecast: money(p?.forecast),
            forecast_share_of_budget: p ? share(p.forecast, p.budget) : null,
            days_left: p?.daysLeft ?? null,
            spend_a_day_now: money(p?.perDayNow),
            spend_a_day_needed: money(p?.perDayNeeded),
            link: link(c.client.id),
          };
        }),
    );
    return { figures_to: figuresTo, count: rows.length, channels: rows, board: link() };
  }

  if (name === "kpis") {
    if (!scope.clientIds) return { error: "Say which client." };
    ctx.kpis ??= await kpiWorld(ctx.deps, { world: w });
    const ck = ctx.kpis.clients.filter((c) => scope.clientIds!.has(c.client.id));
    return {
      figures_to: ctx.kpis.dataTo ? formatDay(`${ctx.kpis.dataTo}T12:00:00Z`) : null,
      clients: ck.map((c) => ({
        client: c.client.name,
        channels: c.channels.map((ch) => ({
          channel: CHANNEL_LABELS[ch.channel],
          kpis: chipsOf(
            ch.readings,
            c.alerts.filter((a) => a.channel === ch.channel).map((a) => a.type),
          ).map((k) => ({ kpi: k.name, now: k.value, change: k.change ?? null, against: k.against ?? null, on_alert: k.alert })),
        })),
        link: link(c.client.id),
      })),
    };
  }

  // open_alerts
  const alerts = await ctx.deps.alerts.list({ status: ["open", "known"] });
  const names = new Map(w.clients.map((c) => [c.client.id, c.client.name]));
  const rows = alerts
    .filter((a) => !scope.clientIds || (a.clientId && scope.clientIds.has(a.clientId)))
    .map((a) => ({
      ref: a.ref,
      client: a.clientId ? (names.get(a.clientId) ?? null) : null,
      channel: a.channel ? (CHANNEL_LABELS[a.channel as keyof typeof CHANNEL_LABELS] ?? a.channel) : null,
      title: a.title,
      severity: a.severity,
      status: a.status,
      since: a.openedAt.slice(0, 10),
    }));
  return { count: rows.length, alerts: rows, alerts_log: `${env.appUrl()}/alerts` };
}
