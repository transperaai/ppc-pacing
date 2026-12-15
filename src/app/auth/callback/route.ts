import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { supabaseForRequest } from "@/lib/supabase/server";
import { completeSignIn } from "@/server/auth/sign-in";
import { supabaseDeps } from "@/server/supabase-deps";

/** Google comes back here. Finish the Supabase session, then apply the sign-in policy. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const fail = (reason: string) => NextResponse.redirect(`${url.origin}/sign-in?error=${reason}`);
  if (!code) return fail("failed");

  const supabase = await supabaseForRequest();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return fail("failed");

  const meta = data.user.user_metadata as { full_name?: string; name?: string };
  const result = await completeSignIn(
    await supabaseDeps(),
    { id: data.user.id, email: data.user.email ?? "", name: meta.full_name ?? meta.name ?? null },
    { bootstrapAdmins: env.bootstrapAdminEmails() },
  );
  if (result.outcome === "refused") {
    await supabase.auth.signOut({ scope: "local" });
    return fail(result.reason);
  }
  return NextResponse.redirect(`${url.origin}/`);
}
