// In-memory stand-ins for ticket #2's records. They follow the same contracts as
// src/server/records-supabase.ts, including save_setting's rules: the value and its
// change-log row are written together, and a restore is a new row.
import { randomUUID } from "node:crypto";
import type { Channel, Client, SizeBand } from "@/lib/clients";
import { targetKey, type StoredSetting } from "@/lib/settings/resolve";
import type { ChangeEntry, ChangeLog, ClientStore, ErrorReport, ErrorReporter, Run, RunStore, SettingsStore } from "@/server/deps";

export function memoryRecords() {
  const clients = new Map<string, Client>();
  const settings = new Map<string, StoredSetting>();
  const log: ChangeEntry[] = [];
  const runs: Run[] = [];
  const errors: { error: unknown; ctx: ErrorReport }[] = [];
  let tick = Date.parse("2026-12-15T00:00:00Z");

  const withRestoredBy = (e: ChangeEntry): ChangeEntry => ({ ...e, restoredById: log.find((r) => r.restoresId === e.id)?.id ?? null });

  const settingsStore: SettingsStore = {
    list: async () => [...settings.values()],
    save: async (s) => {
      if (!s.reason.trim()) throw new Error("reason required");
      const id = `${s.key}|${targetKey(s.target)}`;
      const before = settings.get(id)?.value ?? null;
      if (s.value === null) settings.delete(id);
      else settings.set(id, { key: s.key, target: s.target, value: s.value });
      const entry: ChangeEntry = {
        id: log.length + 1,
        at: new Date((tick += 60_000)).toISOString(),
        source: "app",
        actorId: s.actor.id,
        actorName: s.actor.name,
        kind: "setting",
        action: s.restoresId ? "restored" : s.value === null ? "removed" : "changed",
        subject: s.subject,
        scopeLabel: s.scopeLabel,
        clientId: s.clientId,
        before,
        after: s.value,
        reason: s.reason,
        settingKey: s.key,
        settingTarget: s.target,
        restoresId: s.restoresId ?? null,
        restoredById: null,
      };
      log.push(entry);
      return entry;
    },
  };

  const changeLog: ChangeLog = {
    list: async (f = {}) => log.filter((e) => !f.source || e.source === f.source).reverse().map(withRestoredBy),
    get: async (id) => {
      const e = log.find((r) => r.id === id);
      return e ? withRestoredBy(e) : null;
    },
  };

  const clientStore: ClientStore = {
    list: async () => [...clients.values()],
    get: async (id) => clients.get(id) ?? null,
  };

  const runStore: RunStore = {
    start: async (i) => {
      const run: Run = {
        id: runs.length + 1,
        job: i.job,
        startedAt: new Date().toISOString(),
        finishedAt: null,
        result: "running",
        recordCount: null,
        expectsRecords: i.expectsRecords,
        message: null,
        isTest: i.isTest,
      };
      runs.push(run);
      return run;
    },
    finish: async (id, i) => {
      const run = runs.find((r) => r.id === id)!;
      Object.assign(run, { ...i, finishedAt: new Date().toISOString() });
      return run;
    },
    list: async () => [...runs].reverse(),
  };

  const reporter: ErrorReporter = { report: (error, ctx) => void errors.push({ error, ctx }) };

  return {
    stores: { settingsStore, changeLog, clients: clientStore, runs: runStore, errors: reporter },
    log,
    runs,
    errors,
    addClient(c: { name: string; sizeBand: SizeBand | null; channels: Channel[]; isTest?: boolean }) {
      const client: Client = { id: randomUUID(), isTest: true, ...c };
      clients.set(client.id, client);
      return client;
    },
  };
}
