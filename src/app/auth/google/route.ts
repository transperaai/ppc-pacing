import { NextResponse } from "next/server";
import { supabaseForRequest } from "@/lib/supabase/server";

/** Start Google sign-in through Supabase Auth. */
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const supabase = await supabaseForRequest();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback`, queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) return NextResponse.redirect(`${origin}/sign-in?error=failed`, 303);
  return NextResponse.redirect(data.url, 303);
}
