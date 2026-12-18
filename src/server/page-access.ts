import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { can, type Action } from "@/lib/auth/permissions";
import type { AppUser } from "./deps";
import { resolveActiveUser } from "./guard";
import { pageDeps } from "./supabase-deps";

/** The active user for a page, or a trip to sign-out. Deactivated users are signed out on their next page load. */
export async function pageUser(): Promise<AppUser> {
  const user = await activeUser();
  if (!user) redirect("/auth/sign-out?reason=deactivated");
  return user;
}

/** Looked up once a page view: the layout and the page both ask (speed, 17 Dec). */
const activeUser = cache(async () => resolveActiveUser(await pageDeps()));

/** Same, and the page is hidden (404) from roles that can't see it. */
export async function pageUserWith(action: Action): Promise<AppUser> {
  const user = await pageUser();
  if (!can(user.role, action)) notFound();
  return user;
}
