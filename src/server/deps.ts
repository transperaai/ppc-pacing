import type { Role } from "@/lib/auth/permissions";
import type { ChannelDeal, Client } from "@/lib/clients";
import type { SyncPlan } from "@/lib/hubspot/reconcile";
import type { PortalObject } from "@/lib/test-mode/fake-hubspot";
import type { Outbound, OutboundLog } from "./outbound/http";
import type { RunResult } from "@/lib/runs/outcome";
import type { StoredLine } from "@/lib/budget-edit";
import type { FeedState, MetricRow } from "@/lib/windsor-load";
import type { WindsorAccount } from "@/lib/linking";
import type { SettingValue } from "@/lib/settings/catalogue";
import type { StoredSetting, Target } from "@/lib/settings/resolve";
import type { ClientKpiSetup, DayFigures } from "@/lib/kpis";
import type { HealthLevel } from "@/lib/health";
import type { RecentError } from "@/lib/problem-report";
import type { KeyOutcome } from "@/lib/cut-off";
import type { EntityTotals } from "@/lib/winners";

/** A person in the Team list (F-23). Invited people have no authUserId until they first sign in. */
export type AppUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  active: boolean;
  authUserId: string | null;
  isAccountManager: boolean;
  isEscalationContact: boolean;
  slackUserId: string | null;
  invitedBy: string | null;
  createdAt: string;
};

export type NewAppUser = Pick<AppUser, "email" | "role"> & Partial<Pick<AppUser, "name" | "authUserId" | "invitedBy">>;

export type UserPatch = Partial<
  Pick<AppUser, "role" | "active" | "name" | "authUserId" | "isAccountManager" | "isEscalationContact" | "slackUserId">
>;

export type SignInEvent = "sign_in" | "sign_out" | "refused" | "forced_sign_out";

export type SignInLogEntry = {
  userId: string | null;
  email: string;
  event: SignInEvent;
  reason?: string;
  by?: string | null;
};

export interface UserStore {
  findById(id: string): Promise<AppUser | null>;
  findByEmail(email: string): Promise<AppUser | null>;
  findByAuthUserId(authUserId: string): Promise<AppUser | null>;
  list(): Promise<AppUser[]>;
  insert(user: NewAppUser): Promise<AppUser>;
  update(id: string, patch: UserPatch): Promise<AppUser>;
  countActiveAdmins(): Promise<number>;
}

export interface SignInLog {
  write(entry: SignInLogEntry): Promise<void>;
}

/** Supabase Auth admin actions the app needs. */
export interface AuthAdmin {
  /** End every session of this auth user now and stop them refreshing. */
  revokeSessions(authUserId: string): Promise<void>;
  /** Let a reactivated user sign in again. */
  restoreAccess(authUserId: string): Promise<void>;
  /** Remove the Supabase auth user made by a refused sign-in, so nothing of theirs is kept. */
  discardAuthUser(authUserId: string): Promise<void>;
}

export interface Settings {
  allowedDomains(): Promise<string[]>;
}

export type ChangeSource = "app" | "hubspot" | "system";

/** One row of the change log (F-22). Append-only: a restore is a new row pointing at the one it undid. */
export type ChangeEntry = {
  id: number;
  at: string;
  source: ChangeSource;
  actorId: string | null;
  actorName: string;
  /** What kind of thing changed: "setting" now; budgets, links, statuses and KPI targets in later tickets. */
  kind: string;
  /** "changed", "removed" (back to the normal value) or "restored". */
  action: "changed" | "removed" | "restored";
  subject: string;
  scopeLabel: string;
  clientId: string | null;
  before: unknown;
  after: unknown;
  reason: string;
  settingKey: string | null;
  settingTarget: Target | null;
  /** The row this one restored. */
  restoresId: number | null;
  /** The later row that restored this one, if any. */
  restoredById: number | null;
  /** Budget saves (ticket #13): what happened in HubSpot, e.g. "HubSpot: written". */
  hubspotResult?: string | null;
};

export type SettingSave = {
  key: string;
  target: Target;
  /** null removes the value at this scope, so the next one down applies. */
  value: SettingValue | null;
  actor: { id: string; name: string };
  reason: string;
  subject: string;
  scopeLabel: string;
  clientId: string | null;
  restoresId?: number | null;
};

export interface SettingsStore {
  list(): Promise<StoredSetting[]>;
  /** Writes the value and its change-log row together; returns the log row. */
  save(input: SettingSave): Promise<ChangeEntry>;
}

export interface ChangeLog {
  list(filter?: { source?: ChangeSource; limit?: number; clientIds?: string[] }): Promise<ChangeEntry[]>;
  get(id: number): Promise<ChangeEntry | null>;
}

/**
 * Clients and their channel deals. Both only show the current world: the seeded test
 * clients while test mode is on, the real ones while it is off (F-29).
 */
export interface ClientStore {
  list(): Promise<Client[]>;
  get(id: string): Promise<Client | null>;
  /** Ticket #14: the size band, auto-assigned from the client total. */
  setSizeBand(id: string, band: Client["sizeBand"]): Promise<void>;
}

export interface DealStore {
  list(): Promise<ChannelDeal[]>;
}

/** Writes what the HubSpot sync decided (ticket #4), and the app-only client fields. */
export interface HubspotSyncStore {
  /** The plan's client and deal rows and its change-log lines (source HubSpot), all in one transaction. */
  apply(plan: SyncPlan, reason: string): Promise<void>;
  /** Mute alerts until a date (null unmutes), logged with who and why in the same transaction. */
  setMute(input: { clientId: string; until: string | null; actor: { id: string; name: string }; reason: string }): Promise<ChangeEntry>;
  /** Mark "Removed in HubSpot" lines as listed in a summary, so each is listed once. */
  markRemovalsReported(input: { clientIds: string[]; dealIds: string[]; at: string }): Promise<void>;
}

/** Test mode's fake HubSpot portal (src/lib/test-mode/fake-hubspot.ts). */
export interface TestPortalStore {
  list(): Promise<PortalObject[]>;
  /** Insert or replace these objects. */
  save(objects: PortalObject[]): Promise<void>;
  /** Replace the whole portal (seed load). */
  replace(objects: PortalObject[]): Promise<void>;
}

/** Loads the test-mode seed: removes every test client (and what hangs off them) and writes the seed again, in one transaction. */
export interface TestSeedStore {
  load(rows: { clients: unknown[]; deals: unknown[] }): Promise<{ clients: number; deals: number }>;
  /** Whether the seed's channel deals are there. */
  isLoaded(): Promise<boolean>;
}

export type Run = {
  id: number;
  job: string;
  startedAt: string;
  finishedAt: string | null;
  result: RunResult;
  recordCount: number | null;
  expectsRecords: boolean;
  message: string | null;
  isTest: boolean;
};

export interface RunStore {
  start(input: { job: string; expectsRecords: boolean; isTest: boolean }): Promise<Run>;
  finish(id: number, input: { result: Exclude<RunResult, "running">; recordCount: number; message: string | null }): Promise<Run>;
  list(limit?: number): Promise<Run[]>;
}

/** A Windsor ad account confirmed against a channel deal (ticket #8 adds confirming in the app). */
export type LinkedAccount = {
  id: string;
  dealId: string;
  connector: string;
  accountId: string;
  accountName: string | null;
  isTest: boolean;
};

export type Actor = { id: string; name: string };

/** What a link, unlink or ignore writes to the change log (kind "link"). */
export type LinkLogLine = { subject: string; scopeLabel: string; clientId: string | null; before: unknown; after: unknown; reason: string };

export interface LinkedAccountStore {
  /** The current world's links (test ones in test mode). */
  list(): Promise<LinkedAccount[]>;
  /** Link an account to a channel deal in the current world. Linking the same account again does nothing. Used by the test seed. */
  link(input: { dealId: string; connector: string; accountId: string; accountName: string | null; linkedBy: string | null }): Promise<LinkedAccount>;
  /**
   * A person confirmed a link (ticket #8): the link, clearing any Ignore, and its change-log
   * line, in one transaction. Refused if the account is already linked.
   */
  confirm(input: { dealId: string; connector: string; accountId: string; accountName: string; actor: Actor; log: LinkLogLine }): Promise<{ link: LinkedAccount; entry: ChangeEntry }>;
  /** Remove a link and write its change-log line, in one transaction. Figures already loaded are kept. */
  unlink(input: { connector: string; accountId: string; actor: Actor; log: LinkLogLine }): Promise<ChangeEntry>;
}

/** Windsor's account list as the app last read it (ds-accounts), per world. */
export interface WindsorAccountStore {
  list(): Promise<WindsorAccount[]>;
  /** Record the accounts Windsor listed: new ones get first seen now; known ones get last seen and their current name. */
  seen(accounts: { connector: string; accountId: string; accountName: string }[], at: string): Promise<{ added: number }>;
  /** Test mode seed reset: forget the test world's account list (it's read again straight after). */
  resetTest(): Promise<void>;
  /** Mark an account Ignored (or not), with its change-log line, in one transaction. */
  setIgnored(input: { connector: string; accountId: string; ignored: boolean; actor: Actor; log: LinkLogLine }): Promise<ChangeEntry>;
}

/** Test mode only: accounts "connected in Windsor" on System health, so the fake Windsor lists them (ticket #8 scenario 5). */
export interface TestWindsorStore {
  list(): Promise<{ connector: string; accountId: string; accountName: string; connectedAt: string }[]>;
  connect(a: { connector: string; accountId: string; accountName: string }): Promise<void>;
  /** Back to the seed: nothing connected later. */
  clear(): Promise<void>;
}

export type StoredMetric = MetricRow & { loadedAt: string };

export interface MetricStore {
  /** Insert or overwrite by account + day + level + entity. Returns how many rows were written. */
  upsert(rows: MetricRow[], runId: number): Promise<number>;
  /** The newest day loaded per account, or null if none. */
  newestDates(accountIds: string[]): Promise<Record<string, string | null>>;
  /** A client's stored rows from a day on (current world). */
  forClient(clientId: string, fromDate: string): Promise<StoredMetric[]>;
  /** Spend per account, campaign level, from a day on, and the newest load time (current world). */
  spendByAccount(fromDate: string): Promise<{ accountId: string; spend: number; loadedAt: string | null }[]>;
  /** Spend per client + channel per day, campaign level, from a day on (current world). With a client, that client's only (speed, 17 Dec). */
  dailySpend(fromDate: string, clientId?: string): Promise<{ clientId: string; channel: string; date: string; spend: number }[]>;
  /** Spend per campaign per day from a date (campaign level), for flights tied to campaigns (ticket #16). */
  campaignSpend(fromDate: string, /** Only these channel deals' campaigns (speed, 17 Dec). */ dealIds?: string[]): Promise<{ dealId: string; campaignId: string; campaignName: string; date: string; spend: number }[]>;
  /** Ticket #17: the figures KPIs are worked out from, per client + channel per day, campaign level, from a day on (current world). */
  kpiFigures(fromDate: string, /** Only this client's (speed, 17 Dec). */ clientId?: string): Promise<(DayFigures & { clientId: string; channel: string })[]>;
  /**
   * Ticket #18: every campaign, ad set / ad group and ad's figures added up from one day to
   * another, per channel deal, with its names and its newest status (current world).
   */
  windowTotals(fromDate: string, toDate: string, /** Only this client's (client page). */ clientId?: string): Promise<(EntityTotals & { dealId: string; clientId: string; channel: string })[]>;
}

/** One change-log line for a KPI setup change (kind "kpi"): "Leaselab · Google Ads", "Google Ads KPIs", old and new in words. */
export type KpiLogEntry = { subject: string; scopeLabel: string; before: string; after: string };

/** Ticket #17: each client's KPI setup (client type, KPIs on per channel and Overall, targets, main KPI), per world. */
export interface KpiStore {
  /** Every client's setup in the current world. Clients with none aren't listed. */
  list(): Promise<ClientKpiSetup[]>;
  /** Replace one client's setup and write its change-log lines, in one transaction. Returns the lines written. */
  save(input: { setup: ClientKpiSetup; actor: Actor | null; reason: string; log: KpiLogEntry[] }): Promise<ChangeEntry[]>;
}

export type ChannelFeed = {
  clientId: string;
  channel: string;
  state: FeedState;
  reason: string | null;
  lastGoodDate: string | null;
  lastGoodAt: string | null;
  checkedAt: string;
};

export interface FeedStore {
  list(): Promise<ChannelFeed[]>;
  save(feed: ChannelFeed, runId: number): Promise<void>;
}

export type AlertStatus = "open" | "known" | "closed";
/** Where an alert goes (A3 routing): straight away, the 9:00 summary, or the AM's thread. */
export type AlertRoute = "immediate" | "summary" | "thread";
export type AlertSeverity = "critical" | "high" | "warn" | "info";

export type Alert = {
  id: number;
  ref: string;
  type: string;
  /** Null only for an unmapped Windsor account, which has no client yet. */
  clientId: string | null;
  channel: string | null;
  /** The Windsor account an unmapped alert is about. */
  accountId: string | null;
  accountManager: string | null;
  title: string;
  detail: string;
  status: AlertStatus;
  route: AlertRoute;
  severity: AlertSeverity;
  openedAt: string;
  /** The last load that still found the issue. */
  lastSeenAt: string | null;
  /** How many loads have found it (1 when it opened). */
  timesSeen: number;
  knownAt: string | null;
  knownBy: string | null;
  knownNote: string | null;
  /** The agency day a Known alert comes back to Open and the AM is reminded (Mark known asks: 1, 3 or 7 days). */
  remindOn: string | null;
  /** How many times it has come back after being marked known. From the 2nd, escalation contacts are tagged too. */
  reminders: number;
  lastRemindedAt: string | null;
  /** When the escalation contacts were first tagged. */
  escalatedAt: string | null;
  closedAt: string | null;
  closedReason: string | null;
  /** Who resolved it; null when a load closed it because the issue cleared. */
  closedBy: string | null;
};

export type NewAlert = {
  type: string;
  /** Reference prefix by type, e.g. ND for No data. */
  prefix: string;
  clientId: string | null;
  channel: string | null;
  accountId?: string | null;
  accountManager: string | null;
  title: string;
  detail: string;
  route?: AlertRoute;
  severity?: AlertSeverity;
  runId: number | null;
};

export interface AlertStore {
  /** Open an alert unless one is already open (or known) for the same issue; an existing one gets the new detail and is counted as seen again. */
  open(a: NewAlert): Promise<{ alert: Alert; created: boolean }>;
  /** Close the open alert of this type for this client channel, if any. */
  close(q: { clientId: string; channel: string | null; type: string; reason: string }): Promise<Alert | null>;
  /** Close one alert that isn't closed yet. `by` is the person who resolved it; null when a load closed it. */
  closeById(id: number, q: { reason: string; by: string | null }): Promise<Alert | null>;
  /** Mark an open alert Known with a note until `remindOn` (an agency day). Null if it isn't open. */
  markKnown(id: number, q: { note: string; by: string; remindOn: string }): Promise<Alert | null>;
  /** Bring a Known alert back to Open as a reminder: counts the reminder, and records the first escalation. Null if it isn't Known. */
  remind(id: number, q: { escalated: boolean }): Promise<Alert | null>;
  /** Record that the escalation contacts were tagged (ticket #14: a held HubSpot change after 24 hours). Null if it's closed. */
  markEscalated(id: number): Promise<Alert | null>;
  get(id: number): Promise<Alert | null>;
  /** The current world's alerts, newest first. `status` may be one status or several. */
  list(filter?: { status?: AlertStatus | AlertStatus[]; clientId?: string }): Promise<Alert[]>;
}

/** A change to a channel deal's monthly budget, from the day it takes effect (ticket #9; ticket #13 adds the app's own). */
export type BudgetChange = {
  dealId: string;
  effectiveFrom: string;
  monthlyBudget: number | null;
  previousBudget: number | null;
  source: "hubspot" | "app";
  /** When it was recorded. A channel's dated lines already include every change recorded before they were saved. */
  recordedAt?: string;
};

export interface BudgetChangeStore {
  /** The current world's changes taking effect on or after a day, oldest first. */
  list(fromDate: string): Promise<BudgetChange[]>;
  record(changes: BudgetChange[]): Promise<void>;
}

// ---------- Ticket #13: Edit budget ----------

export type BudgetEditStatus = "scheduled" | "written" | "not_written" | "failed" | "cancelled";

/** A channel's dated lines for a month (F-10), as stored. */
export type StoredBudgetLine = StoredLine & { dealId: string; month: string; savedAt: string };

/** One Edit budget save. */
export type BudgetEdit = {
  id: number;
  clientId: string;
  mode: "client" | "channel";
  dealId: string | null;
  effectiveFrom: string;
  status: BudgetEditStatus;
  /** A failed save that was retried, or a scheduled one that has applied. */
  resolvedFrom: "failed" | "scheduled" | null;
  reason: string;
  clientApproved: boolean;
  big: boolean;
  totalBefore: number | null;
  totalAfter: number | null;
  channels: { dealId: string; label: string; before: number | null; after: number }[];
  /** One channel: the lines saved (null: no dated lines). */
  lines: unknown;
  hubspotResult: string;
  error: string | null;
  actorId: string | null;
  actorName: string;
  createdAt: string;
  resolvedAt: string | null;
};

export type SaveBudgetEdit = {
  /** Resolve this scheduled or failed save instead of adding a new one. */
  editId?: number;
  clientId: string;
  mode: "client" | "channel";
  dealId: string | null;
  effectiveFrom: string;
  status: BudgetEditStatus;
  reason: string;
  clientApproved: boolean;
  big: boolean;
  totalBefore: number | null;
  totalAfter: number | null;
  channels: BudgetEdit["channels"];
  lines: unknown;
  hubspotResult: string;
  error: string | null;
  actor: { id: string | null; name: string };
  /** Logged as System (a scheduled change applying on its day). */
  system?: boolean;
  /** Change the app's budgets (false: only record the save, e.g. HubSpot refused it, or it waits for its day). */
  apply: boolean;
  /** Stale-form check: the values the form opened with. Left out: not checked. */
  expectTotal?: number | null;
  expectDeals: { dealId: string; budget: number | null }[];
  budgetChanges: Omit<BudgetChange, "source" | "recordedAt">[];
  /** Each deal's dated lines for the month after the save; an empty list removes them. */
  lineSets: { dealId: string; month: string; lines: StoredLine[] }[];
  log: { subject: string; scopeLabel: string; before: unknown; after: unknown }[];
};

/** The form's values changed under it: nothing was saved. */
export class StaleBudget extends Error {
  constructor(public readonly now: { field: "total" | "channel"; dealId?: string; now: number | null }[]) {
    super("The budget changed while the form was open.");
  }
}

/** The app's own HubSpot budget values, so the sync can tell them from a change made in HubSpot. */
export type HubspotMark = {
  id: number;
  kind: "writing" | "local";
  objectType: "company" | "deal";
  objectId: string;
  appValue: number | null;
  hubspotValue: number | null;
  clientId: string | null;
  dealId: string | null;
  editId: number | null;
  createdAt: string;
};

/** A big budget change made in HubSpot, held until it is confirmed or the old value kept (F-07; tickets #13 and #14). */
export type HeldChange = {
  id: number;
  clientId: string;
  dealId: string | null;
  field: "channel" | "total";
  /** The app's value when it was held (pacing stays on it). */
  oldValue: number | null;
  /** What HubSpot says now. */
  newValue: number | null;
  status: "waiting" | "confirmed" | "kept";
  changedBy: string | null;
  /** Held because a change scheduled in the app (this Edit budget save) is due to change the same budget. */
  conflictEditId: number | null;
  /** When the escalation contacts were tagged (24 hours after it was held). */
  escalatedAt: string | null;
  /** Reminders sent after the escalation (every 3 days). */
  reminders: number;
  lastRemindedAt: string | null;
  /** Who confirmed it or kept the old value, and why. */
  resolvedBy: string | null;
  reason: string | null;
  resolvedAt: string | null;
  createdAt: string;
};

export type HeldPatch = Partial<Pick<HeldChange, "newValue" | "status" | "escalatedAt" | "reminders" | "lastRemindedAt" | "resolvedBy" | "reason" | "resolvedAt" | "createdAt">>;

export interface BudgetEditStore {
  /** The save, its change-log lines and (when `apply`) the new budgets, in one transaction. Throws StaleBudget when the form is out of date. */
  save(input: SaveBudgetEdit): Promise<number>;
  list(filter?: { clientId?: string; statuses?: BudgetEditStatus[] }): Promise<BudgetEdit[]>;
  get(id: number): Promise<BudgetEdit | null>;
  /** The current world's dated lines for a month (YYYY-MM-01). */
  lines(month: string): Promise<StoredBudgetLine[]>;
  marks(): Promise<HubspotMark[]>;
  addMarks(marks: Omit<HubspotMark, "id" | "createdAt">[]): Promise<number[]>;
  removeMarks(ids: number[]): Promise<void>;
  held(filter?: { status?: HeldChange["status"] }): Promise<HeldChange[]>;
  addHeld(h: Pick<HeldChange, "clientId" | "dealId" | "field" | "oldValue" | "newValue" | "changedBy"> & { conflictEditId?: number | null }): Promise<HeldChange>;
  /** Change a held change. With `whileWaiting`, only if it is still waiting (so two people can't both decide it); null when it wasn't. */
  updateHeld(id: number, patch: HeldPatch, o?: { whileWaiting?: boolean }): Promise<HeldChange | null>;
}

/** A campaign that runs a flight (Austin, 17 Dec): its platform id and name. */
export type ExtraCampaign = { id: string; name: string };

/** An Extra on top of a channel deal's normal budget (ticket #16). Lives in the app only. */
export type Extra = {
  id: string;
  dealId: string;
  name: string;
  amount: number;
  start: string;
  end: string;
  reason: string;
  clientApproved: boolean;
  /** The campaigns that run it; its spend is theirs on its dates. Empty for an Extra saved before campaigns were linked. */
  campaigns: ExtraCampaign[];
  createdAt: string;
  /** Set once the figures reached its last day and its ended line was written. */
  endedAt: string | null;
  endedSpent: number | null;
  endedUnspent: number | null;
  endedReportedAt: string | null;
};

export type ExtraSave = {
  /** null adds a new Extra. */
  id: string | null;
  dealId: string;
  name: string;
  amount: number;
  start: string;
  end: string;
  reason: string;
  clientApproved: boolean;
  campaigns: ExtraCampaign[];
  remove: boolean;
  actor: Actor;
  /** The change log's subject: "White & Co. · Meta". */
  subject: string;
};

export interface ExtraStore {
  /** The current world's Extras (removed ones left out) that touch a day or later, by start date. */
  list(fromDate: string): Promise<Extra[]>;
  /** Add, change or remove an Extra, with its change-log line, in one transaction. Ended Extras are refused. */
  save(input: ExtraSave): Promise<ChangeEntry>;
  /** Store an ended Extra's figures and write its line to the change log (system), once. Returns false if already ended. */
  end(input: { id: string; spent: number; unspent: number; line: string; subject: string }): Promise<boolean>;
  /** Mark ended Extras as listed in a 9:00 summary, so each ended line is listed once. */
  markReported(ids: string[], at: string): Promise<void>;
}

// ---------- Ticket #12: the 9:00 summary ----------

export type SlackPost = { kind: "summary"; day: string; testMode: boolean; channel: string | null; ts: string | null; claimedAt: string; postedAt: string | null };

/** The date keys of what was posted to Slack once a day, so a re-run never posts twice. */
export interface SlackPostStore {
  /** Claim the day's key. False when it's already claimed (posted, or being posted). */
  claim(q: { kind: "summary"; day: string; channel: string }): Promise<boolean>;
  /** Record that the claimed post went out, with its Slack ts. */
  posted(q: { kind: "summary"; day: string; ts: string | null }): Promise<void>;
  /** Give the key back after a failed post, so the next run tries again. */
  release(q: { kind: "summary"; day: string }): Promise<void>;
  /** The newest post of this kind in the current world (test or live). */
  last(kind: "summary"): Promise<SlackPost | null>;
  /** Test mode: forget the test posts (a seed reset). */
  clearTest(): Promise<void>;
}

/** Test mode's clock (ticket #16 time travel): null means the seed's today, 15 Dec 2026. */
export interface TestClockStore {
  get(): Promise<string | null>;
  set(today: string | null): Promise<void>;
}

export type ErrorReport = { step: string; userId?: string | null; input?: unknown };

export interface ErrorReporter {
  /** Send to Sentry with the step, user, version and masked input. */
  report(error: unknown, ctx: ErrorReport): void;
}

// ---------- Ticket #23: system health, report a problem, emergency cut-off ----------

/** The app's one paused flag (A17), checked on every request by src/proxy.ts. */
export type SystemState = {
  paused: boolean;
  pausedAt: string | null;
  pausedById: string | null;
  pausedByName: string | null;
  /** The cut-off was made while test mode was on: its key steps were answered by fakes. */
  pausedInTestMode: boolean;
  /** What happened to each key at the last cut-off or switch-on. */
  keys: KeyOutcome[];
  /** Sign-ins before this time no longer count: everyone signs in again. */
  signedOutBefore: string | null;
  resumedAt: string | null;
  resumedByName: string | null;
  /** Test mode only: fake tools made to fail from System health (e.g. "hubspot_down"). */
  testFaults: string[];
};

export interface SystemStateStore {
  get(): Promise<SystemState>;
  /** `by.id` is null when the watchdog (outside the app) cut it off. */
  pause(i: { by: { id: string | null; name: string }; at: string; testMode: boolean; keys: KeyOutcome[] }): Promise<SystemState>;
  resume(i: { by: Actor; at: string; keys: KeyOutcome[] }): Promise<SystemState>;
  /** End every session now, and make every sign-in before `at` stop counting. Returns how many sessions ended. */
  signOutEveryone(at: string): Promise<number>;
  setTestFaults(faults: string[]): Promise<void>;
}

/** A Report a problem (F-26, A13). Its reference is REQ- and the id. */
export type ProblemReport = {
  id: number;
  ref: string;
  createdAt: string;
  userId: string | null;
  userName: string;
  pageUrl: string;
  pageTitle: string | null;
  message: string;
  version: string;
  recentErrors: RecentError[];
  fromSlack: boolean;
  /** What the alert router said: posted, duplicate, held, failed, or not_sent. */
  routerStatus: string | null;
  isTest: boolean;
};

export type NewProblemReport = Omit<ProblemReport, "id" | "ref" | "createdAt" | "routerStatus" | "isTest">;

export interface ProblemReportStore {
  /** Save in the current world. */
  add(r: NewProblemReport): Promise<ProblemReport>;
  setRouterStatus(id: number, status: string): Promise<void>;
  /** The current world's reports, newest first. */
  list(limit?: number): Promise<ProblemReport[]>;
}

/** One result of a check that runs outside the app (backups, the test suite, vendor usage). */
export type HealthCheckRow = { checkName: string; status: HealthLevel; detail: string; data: unknown; checkedAt: string; isTest: boolean };

export interface HealthCheckStore {
  /** The newest result of each check, current world. */
  latest(): Promise<HealthCheckRow[]>;
  /** Record a result in the current world. */
  record(r: Omit<HealthCheckRow, "checkedAt" | "isTest"> & { checkedAt?: string }): Promise<void>;
}

// ---------- Ticket #21: the AI wrapper and /pacing ask ----------

export type AiOutcome = "running" | "answered" | "unverified" | "capped" | "stopped" | "off" | "failed";

/** One tool call the AI made in a run, with the data it was given back (A12). */
export type AiToolCall = { name: string; args: unknown; result: unknown };

/** An AI run record (A12): one /pacing ask. */
export type AiRun = {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  userId: string | null;
  userName: string;
  question: string;
  model: string;
  outcome: AiOutcome;
  steps: number;
  cost: number;
  toolCalls: AiToolCall[];
  /** What the model wrote. */
  draft: string | null;
  /** What was sent to the person. */
  answer: string | null;
  /** Figures that didn't match, or why the run stopped. */
  problems: string[];
  isTest: boolean;
};

export type AiCallLog = { runId: number | null; day: string; model: string; cost: number; promptTokens: number | null; completionTokens: number | null; status: number | null };

export interface AiStore {
  /** Start a run record in the current world. */
  startRun(r: { userId: string | null; userName: string; question: string; model: string }): Promise<AiRun>;
  finishRun(id: number, r: Pick<AiRun, "outcome" | "steps" | "cost" | "toolCalls" | "draft" | "answer" | "problems">): Promise<void>;
  /** The current world's runs, newest first. */
  runs(limit?: number): Promise<AiRun[]>;
  /** Delete runs (and their calls' link) started before this time. Returns how many went. */
  purgeBefore(at: string): Promise<number>;
  logCall(c: AiCallLog): Promise<void>;
  /** Hold a call's expected cost against the day before it's made, so questions asked at once can't pass the cap together. Returns its id. */
  reserve(c: Omit<AiCallLog, "status" | "promptTokens" | "completionTokens">): Promise<number>;
  /** Replace a hold with what the call cost (status null: it never answered). */
  settle(id: number, c: Pick<AiCallLog, "cost" | "promptTokens" | "completionTokens" | "status">): Promise<void>;
  /** The current world's AI spend on a Melbourne day (US$), and how many calls it was. */
  spentOn(day: string): Promise<{ spent: number; calls: number }>;
  /** Claim the day's notice (80% warning or 100% stop). False when it was already sent. */
  claimNotice(day: string, kind: "warning" | "stop"): Promise<boolean>;
}

/** Everything a server handler touches outside itself. Real ones in supabase-deps.ts. */
export type Deps = {
  currentAuthUser(): Promise<{ id: string; email: string } | null>;
  users: UserStore;
  signInLog: SignInLog;
  authAdmin: AuthAdmin;
  settings: Settings;
  settingsStore: SettingsStore;
  changeLog: ChangeLog;
  clients: ClientStore;
  deals: DealStore;
  runs: RunStore;
  errors: ErrorReporter;
  /** Whether test mode is on (Settings, "Test mode"). Read fresh on every call. */
  testMode(): Promise<boolean>;
  /** The only way out to HubSpot, Windsor and Slack. Answers from saved fakes in test mode. */
  outbound: Outbound;
  outboundLog: OutboundLog;
  testSeed: TestSeedStore;
  linkedAccounts: LinkedAccountStore;
  metrics: MetricStore;
  feeds: FeedStore;
  alerts: AlertStore;
  /** The time now. Tests set it, so the 30-hour stale rule can be checked. */
  now(): Date;
  /** Wait before a retry. Tests make it instant. */
  sleep(ms: number): Promise<void>;
  hubspotSync: HubspotSyncStore;
  testPortal: TestPortalStore;
  windsorAccounts: WindsorAccountStore;
  testWindsor: TestWindsorStore;
  budgetChanges: BudgetChangeStore;
  kpis: KpiStore;
  budgetEdits: BudgetEditStore;
  systemState: SystemStateStore;
  problemReports: ProblemReportStore;
  healthChecks: HealthCheckStore;
  /** The database's size in bytes, for the capacity check; null if it can't be read. */
  databaseSize(): Promise<number | null>;
  extras: ExtraStore;
  testClock: TestClockStore;
  slackPosts: SlackPostStore;
  /** Ticket #21: AI run records, the cost log and the cap notices. */
  ai: AiStore;
};
