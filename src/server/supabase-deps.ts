import "server-only";
import { env } from "@/lib/env";
import { supabaseAdmin, supabaseForRequest } from "@/lib/supabase/server";
import { resolveSetting } from "@/lib/settings/resolve";
import type { AppUser, Deps, UserPatch, UserStore } from "./deps";
import { sentryReporter } from "./errors";
import {
  alertStore,
  changeLog,
  clientStore,
  dealStore,
  feedStore,
  hubspotSyncStore,
  linkedAccountStore,
  metricStore,
  outboundLog,
  runStore,
  settingsStore,
  testPortalStore,
  testSeedStore,
  testWindsorStore,
  budgetChangeStore,
  budgetEditStore,
  extraStore,
  testClockStore,
  slackPostStore,
  windsorAccountStore,
  kpiStore,
  systemStateStore,
  problemReportStore,
  healthCheckStore,
  databaseSize,
} from "./records-supabase";
import { TEST_MODE_KEY } from "@/lib/settings/catalogue";
import { createOutbound } from "./outbound/http";
import { answerFake } from "./outbound/fakes";

type Row = {
  id: string;
  email: string;
  name: string | null;
  role: AppUser["role"];
  active: boolean;
  auth_user_id: string | null;
  is_account_manager: boolean;
  is_escalation_contact: boolean;
  slack_user_id: string | null;
  invited_by: string | null;
  created_at: string;
};

const toUser = (r: Row): AppUser => ({
  id: r.id,
  email: r.email,
  name: r.name,
  role: r.role,
  active: r.active,
  authUserId: r.auth_user_id,
  isAccountManager: r.is_account_manager,
  isEscalationContact: r.is_escalation_contact,
  slackUserId: r.slack_user_id,
  invitedBy: r.invited_by,
  createdAt: r.created_at,
});

const toRow = (p: UserPatch) => {
  const row: Partial<Row> = {};
  if (p.role !== undefined) row.role = p.role;
  if (p.active !== undefined) row.active = p.active;
  if (p.name !== undefined) row.name = p.name;
  if (p.authUserId !== undefined) row.auth_user_id = p.authUserId;
  if (p.isAccountManager !== undefined) row.is_account_manager = p.isAccountManager;
  if (p.isEscalationContact !== undefined) row.is_escalation_contact = p.isEscalationContact;
  if (p.slackUserId !== undefined) row.slack_user_id = p.slackUserId;
  return row;
};

type Result<T> = { data: T | null; error: { message: string } | null };

/** Throw on a Supabase error, otherwise return the data. */
function check<T>(res: Result<T>): T | null {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

function checkOne<T>(res: Result<T>): T {
  const data = check(res);
  if (data === null) throw new Error("Expected a row");
  return data;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function userStore(db: ReturnType<typeof supabaseAdmin>): UserStore {
  const one = async (column: string, value: string) =>
    check(await db.from("app_users").select("*").eq(column, value).maybeSingle<Row>()) ?? null;
  return {
    // An id that isn't a uuid can't exist, and Postgres would reject it, so answer "not found".
    findById: async (id) => (UUID.test(id) ? ((r) => (r ? toUser(r) : null))(await one("id", id)) : null),
    findByEmail: async (email) => ((r) => (r ? toUser(r) : null))(await one("email", email.toLowerCase())),
    findByAuthUserId: async (id) => ((r) => (r ? toUser(r) : null))(await one("auth_user_id", id)),
    list: async () => ((check(await db.from("app_users").select("*").order("email")) ?? []) as Row[]).map(toUser),
    insert: async (u) =>
      toUser(
        checkOne(
          await db
            .from("app_users")
            .insert({
              email: u.email.toLowerCase(),
              role: u.role,
              name: u.name ?? null,
              auth_user_id: u.authUserId ?? null,
              invited_by: u.invitedBy ?? null,
            })
            .select("*")
            .single<Row>(),
        ),
      ),
    update: async (id, patch) =>
      toUser(checkOne(await db.from("app_users").update(toRow(patch)).eq("id", id).select("*").single<Row>())),
    countActiveAdmins: async () => {
      const res = await db.from("app_users").select("id", { count: "exact", head: true }).eq("role", "admin").eq("active", true);
      if (res.error) throw new Error(res.error.message);
      return res.count ?? 0;
    },
  };
}

/** About 100 years: Supabase's way to stop a user refreshing their session. */
const BAN_FOREVER = "876000h";

export async function supabaseDeps(): Promise<Deps> {
  const db = supabaseAdmin();
  const store = settingsStore(db);
  const testMode = async () => resolveSetting(TEST_MODE_KEY, await store.list()).value === true;
  const log = outboundLog(db);
  const portal = testPortalStore(db);
  const testWindsor = testWindsorStore(db);
  const state = systemStateStore(db);
  return {
    currentAuthUser: async () => {
      const { data } = await (await supabaseForRequest()).auth.getUser();
      return data.user ? { id: data.user.id, email: data.user.email ?? "" } : null;
    },
    users: userStore(db),
    signInLog: {
      write: async (e) => {
        check(
          await db.from("sign_in_log").insert({ user_id: e.userId, email: e.email, event: e.event, reason: e.reason ?? null, by_user_id: e.by ?? null }),
        );
      },
    },
    authAdmin: {
      revokeSessions: async (id) => {
        check<unknown>(await db.auth.admin.updateUserById(id, { ban_duration: BAN_FOREVER }));
      },
      restoreAccess: async (id) => {
        check<unknown>(await db.auth.admin.updateUserById(id, { ban_duration: "none" }));
      },
      discardAuthUser: async (id) => {
        check<unknown>(await db.auth.admin.deleteUser(id));
      },
    },
    settings: {
      // Saved on Settings once an Admin sets it; until then the env value (default aperitif.agency).
      allowedDomains: async () => {
        const key = "signIn.allowedDomains";
        const stored = await store.list();
        return stored.some((s) => s.key === key) ? (resolveSetting(key, stored).value as string[]) : env.allowedSignInDomains();
      },
    },
    settingsStore: store,
    changeLog: changeLog(db),
    clients: clientStore(db, testMode),
    deals: dealStore(db, testMode),
    runs: runStore(db),
    errors: sentryReporter,
    testMode,
    outboundLog: log,
    outbound: createOutbound({ testMode, fetch: (...a) => fetch(...a), fakes: (req) => answerFake(req, { portal, windsorConnected: () => testWindsor.list(), routerCalls: () => log.list({ service: "router", testMode: true, limit: 200 }), faults: async () => (await state.get()).testFaults }), log, credentials: env.connectorCredentials }),
    testSeed: testSeedStore(db),
    linkedAccounts: linkedAccountStore(db, testMode),
    metrics: metricStore(db, testMode),
    feeds: feedStore(db, testMode),
    alerts: alertStore(db, testMode),
    now: () => new Date(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    hubspotSync: hubspotSyncStore(db),
    testPortal: portal,
    windsorAccounts: windsorAccountStore(db, testMode),
    testWindsor,
    budgetChanges: budgetChangeStore(db, testMode),
    kpis: kpiStore(db, testMode),
    budgetEdits: budgetEditStore(db, testMode),
    systemState: state,
    problemReports: problemReportStore(db, testMode),
    healthChecks: healthCheckStore(db, testMode),
    databaseSize: () => databaseSize(db),
    extras: extraStore(db, testMode),
    testClock: testClockStore(db),
    slackPosts: slackPostStore(db, testMode),
  };
}
