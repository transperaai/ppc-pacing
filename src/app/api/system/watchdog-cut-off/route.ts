import { signed } from "@/server/guard";
import { watchdogCutOff } from "@/server/watchdog-cut-off";

const deps = async () => (await import("@/server/supabase-deps")).supabaseDeps();

// Called by Aperitif's watchdog (shared services), not a person: it must carry the router signature.
export const POST = signed("Alert router signature (watchdog)", async (req: Request) => watchdogCutOff(req, await deps()));
