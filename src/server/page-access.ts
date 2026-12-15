import "server-only";
import { notFound, redirect } from "next/navigation";
import { can, type Action } from "@/lib/auth/permissions";
import type { AppUser } from "./deps";
import { resolveActiveUser } from "./guard";
import { supabaseDeps } from "./supabase-deps";

/** The active user for a page, or a trip to sign-out. Deactivated users are signed out on their next page load. */
export async function pageUser(): Promise<AppUser> {
  const user = await resolveActiveUser(await supabaseDeps());
  if (!user) redirect("/auth/sign-out?reason=deactivated");
  return user;
}

/** Same, and the page is hidden (404) from roles that can't see it. */
export async function pageUserWith(action: Action): Promise<AppUser> {
  const user = await pageUser();
  if (!can(user.role, action)) notFound();
  return user;
}
