import Link from "next/link";
import { cookies } from "next/headers";
import { menuFor } from "@/lib/auth/menu";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { designKitAvailable } from "@/lib/design-kit";
import { isSidebarCollapsed, parseTheme, SIDEBAR_COOKIE, THEME_COOKIE } from "@/lib/theme";
import { SessionCheck } from "@/components/session-check";
import { Sidebar } from "@/components/shell/sidebar";
import { UserMenu } from "@/components/shell/user-menu";
import styles from "@/components/shell/shell.module.css";
import { pageUser } from "@/server/page-access";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await pageUser();
  const jar = await cookies();
  const theme = parseTheme(jar.get(THEME_COOKIE)?.value);
  const collapsed = isSidebarCollapsed(jar.get(SIDEBAR_COOKIE)?.value);
  return (
    <div className={styles.shell} data-shell data-sidebar={collapsed ? "collapsed" : "expanded"}>
      <Sidebar items={menuFor(user.role)} showKit={designKitAvailable(process.env.VERCEL_ENV, user.role)} collapsed={collapsed} />
      <div className={styles.main}>
        <header className={styles.topbar}>
          <Link href="/" className={styles.mobileBrand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/aperitif-logo.svg" alt="Aperitif" />
            Pacing
          </Link>
          <div className={styles.topbarSpacer} />
          {/* Status slot: data freshness, HubSpot health and "Viewing as" arrive with the tickets that make them work. */}
          <div className={styles.status} />
          <UserMenu name={user.name ?? user.email} email={user.email} role={ROLE_LABELS[user.role]} theme={theme} />
        </header>
        <main className={styles.content}>{children}</main>
      </div>
      <SessionCheck />
    </div>
  );
}
