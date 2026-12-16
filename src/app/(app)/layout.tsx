import Link from "next/link";
import { menuFor } from "@/lib/auth/menu";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { SessionCheck } from "@/components/session-check";
import { TestModeBanner } from "@/components/test-mode-banner";
import { pageUser } from "@/server/page-access";
import { supabaseDeps } from "@/server/supabase-deps";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await pageUser();
  const testMode = await (await supabaseDeps()).testMode();
  return (
    <div className="with-banner">
    {testMode && <TestModeBanner />}
    <div className="shell">
      <nav className="side" aria-label="Main">
        <div className="brand">PPC Pacing</div>
        {menuFor(user.role).map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
          </Link>
        ))}
        <div className="who">
          <div>{user.name ?? user.email}</div>
          <div>{ROLE_LABELS[user.role]}</div>
          <form action="/auth/sign-out" method="post">
            <button type="submit" style={{ marginTop: 8 }}>Sign out</button>
          </form>
        </div>
      </nav>
      <main>{children}</main>
      <SessionCheck />
    </div>
    </div>
  );
}
