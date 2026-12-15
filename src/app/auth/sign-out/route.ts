import { NextResponse } from "next/server";
import { supabaseForRequest } from "@/lib/supabase/server";
import { recordSignOut } from "@/server/auth/sign-in";
import { supabaseDeps } from "@/server/supabase-deps";

/** Sign out: log it, clear the session cookie, back to /sign-in. */
async function signOut(request: Request) {
  const url = new URL(request.url);
  const supabase = await supabaseForRequest();
  const { data } = await supabase.auth.getUser();
  if (data.user) await recordSignOut(await supabaseDeps(), data.user.id);
  await supabase.auth.signOut({ scope: "local" });
  const reason = url.searchParams.get("reason") === "deactivated" ? "deactivated" : "signed_out";
  return NextResponse.redirect(`${url.origin}/sign-in?error=${reason}`, 303);
}

export const POST = signOut;
// GET is used by an open page when its session check is refused (deactivated user).
export const GET = signOut;
