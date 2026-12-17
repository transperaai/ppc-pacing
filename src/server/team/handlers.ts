import { z } from "zod";
import { ROLES } from "@/lib/auth/permissions";
import { guarded, jsonResponse } from "../guard";

const inviteBody = z.object({
  email: z.email().transform((e) => e.trim().toLowerCase()),
  role: z.enum(ROLES).default("viewer"),
});

const updateBody = z
  .object({
    role: z.enum(ROLES),
    active: z.boolean(),
    name: z.string().trim().max(200).nullable(),
    isAccountManager: z.boolean(),
    isEscalationContact: z.boolean(),
    // A Slack member ID (U… or W…), so messages can tag them.
    slackUserId: z.string().trim().toUpperCase().regex(/^[UW][A-Z0-9]{6,49}$/).nullable(),
  })
  .partial()
  .strict();

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

/** F-23: invite by Google email. New people are Viewers unless the Admin picks a role. */
export const inviteUser = guarded("users.write", async (req, { user, deps }) => {
  const parsed = inviteBody.safeParse(await readJson(req));
  if (!parsed.success) return jsonResponse({ error: "Enter a valid email address." }, 400);
  const { email, role } = parsed.data;
  if (await deps.users.findByEmail(email)) return jsonResponse({ error: "That person is already on the team." }, 409);
  const created = await deps.users.insert({ email, role, invitedBy: user.id });
  return jsonResponse(created, 201);
});

/** F-23: change role, Slack user, AM and escalation flags, or deactivate (signs them out). */
export const updateUser = guarded("users.write", async (req, { user, deps, params }) => {
  const parsed = updateBody.safeParse(await readJson(req));
  if (!parsed.success) return jsonResponse({ error: "Check the fields and try again." }, 400);
  const patch = parsed.data;

  const target = await deps.users.findById(params.id ?? "");
  if (!target) return jsonResponse({ error: "No such person." }, 404);

  const losesAdmin =
    target.role === "admin" && target.active && ((patch.role && patch.role !== "admin") || patch.active === false);
  if (losesAdmin && (await deps.users.countActiveAdmins()) <= 1) {
    return jsonResponse({ error: "Keep at least one active Admin." }, 409);
  }

  const updated = await deps.users.update(target.id, patch);

  if (patch.active === false && target.active) {
    if (target.authUserId) await deps.authAdmin.revokeSessions(target.authUserId);
    await deps.signInLog.write({ userId: target.id, email: target.email, event: "forced_sign_out", reason: "deactivated", by: user.id });
  }
  if (patch.active === true && !target.active && target.authUserId) {
    await deps.authAdmin.restoreAccess(target.authUserId);
  }
  return jsonResponse(updated);
});
