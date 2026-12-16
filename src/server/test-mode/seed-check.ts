import { createHash } from "node:crypto";
import type { ChannelDeal, Client } from "@/lib/clients";
import type { StoredSetting } from "@/lib/settings/resolve";
import { SEED, seedRows } from "@/lib/test-mode/seed";

// "The seed is the same every time" (F-29, ticket #3 scenario 3), made checkable: a
// short fingerprint of every seeded client, channel deal and client exception as the
// app sees them now, next to the fingerprint the seed reference should give.

type Snapshot = {
  clients: { id: string; name: string; sizeBand: string | null; am: string | null; total: number | null; currency: string | null; channels: string[]; status: string; removed: boolean; mute: string | null }[];
  deals: { id: string; clientId: string; hubspotDealId: string | null; dealName: string; channel: string | null; budget: number | null; status: string; am: string | null; removed: boolean }[];
  exceptions: { key: string; target: unknown; value: unknown }[];
};

const byId = <T extends { id: string }>(a: T, b: T) => a.id.localeCompare(b.id);

function fingerprint(s: Snapshot): string {
  return createHash("sha256").update(JSON.stringify(s)).digest("hex").slice(0, 12);
}

function snapshot(clients: Client[], deals: ChannelDeal[], settings: StoredSetting[]): Snapshot {
  const ids = new Set(clients.map((c) => c.id));
  return {
    clients: clients
      .map((c) => ({
        id: c.id,
        name: c.name,
        sizeBand: c.sizeBand,
        am: c.accountManager ?? null,
        total: c.totalBudget ?? null,
        currency: c.currency ?? null,
        channels: [...c.channels].sort(),
        status: c.ppcStatus ?? "active",
        removed: !!c.removedInHubspotAt,
        mute: c.muteUntil ?? null,
      }))
      .sort(byId),
    deals: deals
      .filter((d) => ids.has(d.clientId))
      .map((d) => ({
        id: d.id,
        clientId: d.clientId,
        hubspotDealId: d.hubspotDealId,
        dealName: d.dealName,
        channel: d.channel,
        budget: d.monthlyBudget,
        status: d.ppcStatus,
        am: d.accountManager ?? null,
        removed: !!d.removedInHubspotAt,
      }))
      .sort(byId),
    exceptions: settings
      .filter((s) => "clientId" in s.target && ids.has(s.target.clientId))
      .map((s) => ({ key: s.key, target: s.target, value: s.value }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  };
}

export type SeedCheck = {
  clients: number;
  deals: number;
  exceptions: number;
  monthlyTotal: number;
  fingerprint: string;
  expected: string;
  matches: boolean;
};

export function seedCheck(clients: Client[], deals: ChannelDeal[], settings: StoredSetting[]): SeedCheck {
  const now = snapshot(clients, deals, settings);
  const rows = seedRows();
  const expected = fingerprint({
    clients: rows.clients
      .map((c) => ({
        id: c.id,
        name: c.name,
        sizeBand: c.size_band,
        am: c.account_manager,
        total: c.total_budget,
        currency: c.currency,
        channels: [...c.channels].sort(),
        status: c.ppc_status,
        removed: false,
        mute: null,
      }))
      .sort(byId),
    deals: rows.deals
      .map((d) => ({
        id: d.id,
        clientId: d.client_id,
        hubspotDealId: d.hubspot_deal_id,
        dealName: d.deal_name,
        channel: d.channel,
        budget: d.monthly_budget,
        status: d.ppc_status,
        am: d.account_manager,
        removed: false,
      }))
      .sort(byId),
    exceptions: [],
  });
  const got = fingerprint(now);
  return {
    clients: now.clients.length,
    deals: now.deals.length,
    exceptions: now.exceptions.length,
    monthlyTotal: now.clients.reduce((s, c) => s + (c.total ?? 0), 0),
    fingerprint: got,
    expected,
    matches: got === expected,
  };
}

export const SEED_CLIENT_COUNT = SEED.length;
