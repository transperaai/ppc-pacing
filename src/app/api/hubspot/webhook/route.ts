import { signed } from "@/server/guard";
import { handleWebhook } from "@/server/hubspot/webhook";

const deps = async () => (await import("@/server/supabase-deps")).supabaseDeps();

// Called by HubSpot, not a person: every request must carry HubSpot's v3 signature.
export const POST = signed("HubSpot signature v3", async (req: Request) => handleWebhook(req, await deps()));
