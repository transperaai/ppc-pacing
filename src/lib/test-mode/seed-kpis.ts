import type { ClientKpiSetup, KpiLine } from "@/lib/kpis";
import { SEED } from "./seed";

// Ticket #17: the seeded clients' KPI setups (seed reference, "KPIs" column). Loading or
// resetting the seed writes exactly these, so the KPI done scenarios give the same numbers.
// With the normal figures every KPI here is within its threshold; only the KPI scenarios
// on System health move one past it.
//
// - Complete (every channel has a main KPI): Aussie Buckets, MUJI, White & Co., Seeded Pinterest Co.
// - Incomplete: Bargain Car Rentals (TikTok has none), Leaselab (ChatGPT has none),
//   easyaml.com and Seeded Reddit Co. (no KPIs at all: pacing alerts only).
// - Bargain Car Rentals' Google Ads has CPA as its main KPI (ticket #18's winners scenarios).
// - Leaselab's Google Ads watches CPA only, with a $80 target (scenarios 2 and 3).
// - MUJI's Meta watches CTR with no target, so only against its 4-week average (scenario 4).

const id = (name: string) => SEED.find((c) => c.name === name)!.id;
const on = (kpi: KpiLine["kpi"], target: number | null = null): KpiLine => ({ kpi, target });
const scope = (main: KpiLine["kpi"], ...kpis: KpiLine[]) => ({ main, kpis });

export const SEED_KPIS: readonly ClientKpiSetup[] = [
  {
    clientId: id("Aussie Buckets"),
    clientType: "ecommerce",
    scopes: {
      overall: scope("roas", on("roas", 2.4)),
      google_ads: scope("roas", on("roas", 2.6), on("value"), on("cpa", 35)),
      meta: scope("roas", on("roas", 1.9), on("cpa")),
      microsoft: scope("roas", on("roas")),
    },
  },
  {
    clientId: id("Bargain Car Rentals"),
    clientType: "ecommerce",
    scopes: {
      overall: scope("roas", on("roas")),
      // Ticket #18: Google's main KPI is CPA, so the winners scan compares cost per booking (scenario 1).
      google_ads: scope("cpa", on("cpa"), on("roas", 1.6), on("value")),
      meta: scope("roas", on("roas", 1.5)),
    },
  },
  {
    clientId: id("Leaselab"),
    clientType: "lead_gen",
    scopes: {
      overall: scope("cpa", on("cpa", 55), on("conv")),
      google_ads: scope("cpa", on("cpa", 80)),
      meta: scope("cpa", on("cpa", 35), on("ctr", 0.035)),
      microsoft: scope("cpa", on("cpa")),
    },
  },
  {
    clientId: id("MUJI"),
    clientType: "ecommerce",
    scopes: {
      overall: scope("roas", on("roas", 1.1)),
      meta: scope("roas", on("roas", 1.1), on("ctr")),
      tiktok: scope("roas", on("roas", 1.4)),
      google_ads: scope("roas", on("roas")),
    },
  },
  {
    clientId: id("White & Co."),
    clientType: "ecommerce",
    scopes: {
      overall: scope("roas", on("roas", 1.8)),
      google_ads: scope("roas", on("roas", 1.5), on("cpa", 45)),
      meta: scope("roas", on("roas", 2.8)),
    },
  },
  {
    clientId: id("Seeded Pinterest Co."),
    clientType: "awareness",
    scopes: {
      overall: scope("cpm", on("cpm", 90), on("ctr")),
      pinterest: scope("cpm", on("cpm", 90), on("ctr"), on("freq", 2)),
    },
  },
];
