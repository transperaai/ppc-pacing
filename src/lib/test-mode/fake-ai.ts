import { matchName } from "@/lib/ai/names";

// Ticket #21: the AI in test mode. Nothing leaves the app, so this stands in for the model
// behind OpenRouter: it answers chat completions the way a careful model would, through
// the same tools, so the whole /pacing ask path (cap, cost log, tool calls, the figure
// check, run records) runs for real on the seeded clients without spending anything.
// It reads the question for a few plain intents (overspending, underspending, critical,
// KPIs, alerts, a budget change); anything else gets every channel's pacing.
//
// Each fake call costs FAKE_CALL_COST (US$0.004, about what a Sonnet call costs), so the
// daily cap can be reached in test mode in a few questions with a 1c cap.
//
// Test fault "ai_wrong_figure" (System health, test mode): the fake writes a wrong dollar
// figure into its answer, so the figure check has something to catch.

export const FAKE_CALL_COST = 0.004;
export const AI_WRONG_FIGURE = "ai_wrong_figure";

type Msg = { role: string; content?: string | null; tool_calls?: { id: string; type?: string; function: { name: string; arguments: string } }[]; tool_call_id?: string };
type Body = { model?: string; messages?: Msg[] };

const done = (message: Partial<Msg>, body: Body) => {
  const promptTokens = Math.ceil(JSON.stringify(body.messages ?? []).length / 4);
  const completionTokens = Math.ceil(JSON.stringify(message).length / 4);
  return {
    id: `gen-test-${Date.now().toString(36)}`,
    model: body.model ?? "test",
    choices: [{ index: 0, finish_reason: message.tool_calls ? "tool_calls" : "stop", message: { role: "assistant", content: message.content ?? null, ...(message.tool_calls ? { tool_calls: message.tool_calls } : {}) } }],
    usage: { prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: promptTokens + completionTokens, cost: FAKE_CALL_COST },
  };
};

const call = (name: string, args: Record<string, unknown>, n: number) => ({ tool_calls: [{ id: `call_${n}`, type: "function", function: { name, arguments: JSON.stringify(args) } }] as Msg["tool_calls"] });

type Row = { client: string; channel: string; status: string; spent_to_date: string | null; monthly_budget: string | null; expected_to_date: string | null; variance: string | null };

function intent(q: string) {
  const t = q.toLowerCase();
  if (/\b(change|set|increase|raise|lower|cut|reduce|move|update|edit|add)\b.*\bbudget/.test(t) || /\bbudget\b.*\b(to|by)\s*\$/.test(t)) return "budget_change" as const;
  if (/\bkpis?\b|roas|\bcpa\b|\bctr\b|\bcpc\b|conversion|performance/.test(t)) return "kpis" as const;
  if (/\balerts?\b/.test(t)) return "alerts" as const;
  return "pacing" as const;
}

function statusOf(q: string) {
  const t = q.toLowerCase();
  if (/over ?spend|overpac|\bover\b|ahead/.test(t)) return "overspending";
  if (/under ?spend|underpac|\bunder\b|behind/.test(t)) return "underspending";
  if (/critical/.test(t)) return "critical";
  if (/on track/.test(t)) return "on_track";
  if (/off pace|attention|problem|worry/.test(t)) return "off_pace";
  return "any";
}

const STATUS_WORDS: Record<string, string> = { overspending: "overspending", underspending: "underspending", critical: "critical", on_track: "on track", off_pace: "off pace", any: "being paced" };

/** The names in the question: each word and pair of words matched against the clients and AMs listed. */
function scopeFrom(q: string, clients: { client: string; account_manager: string | null }[]): { client?: string; account_manager?: string } {
  const words = q.replace(/[’']s\b/g, "").split(/[^A-Za-z0-9&.]+/).filter((w) => w.length >= 3);
  const grams = [...words.map((_, i) => words.slice(i, i + 2).join(" ")), ...words];
  const ams = [...new Set(clients.map((c) => c.account_manager).filter((a): a is string => !!a))];
  for (const g of grams) {
    const am = matchName(g, ams);
    if ("match" in am && am.match.toLowerCase().startsWith(g.toLowerCase().slice(0, 3))) return { account_manager: am.match };
  }
  for (const g of grams) {
    if (/^(which|what|how|clients?|channels?|the|are|is|over|under|spending|pacing|month|this|today|kpis?|alerts?)$/i.test(g)) continue;
    const c = matchName(g, clients.map((x) => x.client));
    if ("match" in c) return { client: c.match };
  }
  return {};
}

function answer(q: string, scope: { client?: string; account_manager?: string }, toolName: string, result: Record<string, unknown>, status: string): string {
  const who = scope.account_manager ? `${scope.account_manager}'s clients` : scope.client ? scope.client : "all clients";
  const to = typeof result.figures_to === "string" ? ` (figures to ${result.figures_to})` : "";
  if (result.error) return String(result.error);
  if (toolName === "open_alerts") {
    const alerts = (result.alerts ?? []) as { ref: string; title: string; status: string }[];
    if (!alerts.length) return `No open alerts for ${who}.`;
    return [`${alerts.length === 1 ? "1 open alert" : `${alerts.length} open alerts`} for ${who}:`, ...alerts.slice(0, 8).map((a) => `• ${a.ref}: ${a.title} (${a.status})`)].join("\n");
  }
  if (toolName === "kpis") {
    const cs = (result.clients ?? []) as { client: string; channels: { channel: string; kpis: { kpi: string; now: string; change: string | null; against: string | null; on_alert: boolean }[] }[] }[];
    const lines = cs.flatMap((c) => c.channels.filter((ch) => ch.kpis.length).map((ch) => `• *${c.client} · ${ch.channel}*: ${ch.kpis.map((k) => `${k.kpi} ${k.now}${k.change ? ` ${k.change} ${k.against ?? ""}`.trimEnd() : ""}${k.on_alert ? " (on alert)" : ""}`).join(", ")}`));
    return lines.length ? [`KPIs for ${who}${to}:`, ...lines].join("\n") : `${who} has no KPIs switched on yet${to}.`;
  }
  const rows = (result.channels ?? []) as Row[];
  if (!rows.length) return `None of ${who}'s channels are ${STATUS_WORDS[status]}${to}.`;
  return [
    `${rows.length === 1 ? "1 channel" : `${rows.length} channels`} ${status === "any" ? "for" : `${rows.length === 1 ? "is" : "are"} ${STATUS_WORDS[status]} for`} ${who}${to}:`,
    ...rows.map((r) => `• *${r.client} · ${r.channel}*: ${r.status}. Spent ${r.spent_to_date ?? "nothing"} of ${r.monthly_budget ?? "no budget"}${r.expected_to_date ? `, expected ${r.expected_to_date} by now` : ""}.`),
  ].join("\n");
}

/** A wrong figure: the first dollar amount with $1,000 added. */
export function withWrongFigure(text: string): string {
  return text.replace(/\$(\d[\d,]*(?:\.\d+)?)/, (_, n: string) => `$${(Number(n.replace(/,/g, "")) + 1000).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
}

export function fakeAiCompletion(body: Body, o: { wrongFigure: boolean }) {
  const messages = body.messages ?? [];
  const userText = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const q = /<question>([\s\S]*?)<\/question>/.exec(userText)?.[1]?.trim() ?? userText;
  const results = messages.filter((m) => m.role === "tool");
  const parse = (m: Msg | undefined) => {
    try {
      return JSON.parse(m?.content ?? "{}") as Record<string, unknown>;
    } catch {
      return {};
    }
  };
  const kind = intent(q);
  if (kind === "budget_change")
    return done({ content: "I can't change budgets: Slack can only read. Change it with Edit budget on the client's page in the app, which also updates HubSpot." }, body);

  // Step 1: learn the names. Step 2: the query. Step 3: the answer.
  if (!results.length) return done(call("list_clients", {}, 1), body);
  const listed = (parse(results[0]).clients ?? []) as { client: string; account_manager: string | null }[];
  const scope = scopeFrom(q, listed);
  const status = statusOf(q);
  const toolName = kind === "kpis" ? "kpis" : kind === "alerts" ? "open_alerts" : "pacing";
  if (results.length === 1) {
    if (toolName === "kpis" && !scope.client) return done({ content: "Which client's KPIs? Ask again with the client's name." }, body);
    return done(call(toolName, toolName === "pacing" ? { ...scope, status } : scope, 2), body);
  }
  const text = answer(q, scope, toolName, parse(results[results.length - 1]), status);
  return done({ content: o.wrongFigure ? withWrongFigure(text) : text }, body);
}
