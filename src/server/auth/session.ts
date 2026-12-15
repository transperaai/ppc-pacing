import type { Deps } from "../deps";
import { jsonResponse, resolveActiveUser } from "../guard";

/** GET /api/session: 200 with the user's role while active, 401 once signed out or deactivated. */
export async function sessionStatus(deps: Deps): Promise<Response> {
  const user = await resolveActiveUser(deps);
  if (!user) return jsonResponse({ error: "Signed out." }, 401);
  return jsonResponse({ email: user.email, name: user.name, role: user.role });
}
