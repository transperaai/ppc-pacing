"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { Activity, Bell, Building2, History, Inbox, LayoutGrid, Menu as MenuIcon, Palette, PanelLeftClose, PanelLeftOpen, SlidersHorizontal, Target, Trophy, Users, X } from "lucide-react";
import type { MenuItem } from "@/lib/auth/menu";
import { SIDEBAR_COOKIE } from "@/lib/theme";
import { Badge, Button, Tooltip, cx } from "@/components/ui";
import styles from "./shell.module.css";

// Each screen's icon. Later tickets add theirs here alongside their MENU entry.
const ICONS: Record<string, ComponentType<{ size?: number; "aria-hidden"?: boolean }>> = {
  "/": LayoutGrid,
  "/budget-changes": Inbox,
  "/winners": Trophy,
  "/clients": Building2,
  "/kpi-targets": Target,
  "/alerts": Bell,
  "/change-log": History,
  "/settings": SlidersHorizontal,
  "/system-health": Activity,
  "/team": Users,
  "/design-kit": Palette,
};

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

function NavLink({ item, path, extra, rail }: { item: Pick<MenuItem, "href" | "label">; path: string; extra?: React.ReactNode; rail: boolean }) {
  const Icon = ICONS[item.href] ?? LayoutGrid;
  const active = isActive(path, item.href);
  const link = (
    // Speed (17 Dec): each menu page is fetched with its figures in the background, so a click shows it at once.
    <Link href={item.href} prefetch className={cx(styles.link, active && styles.active)} aria-current={active ? "page" : undefined} aria-label={rail ? item.label : undefined}>
      <Icon size={18} aria-hidden />
      <span className={styles.label}>{item.label}</span>
      {extra}
    </Link>
  );
  // In the icon rail, the name shows in a tooltip beside the icon.
  return rail ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link;
}

/** Left navigation. Collapses to an icon rail on desktop; on phones it slides in from the menu button. */
export function Sidebar({ items, showKit, collapsed: initial, counts = {} }: { items: MenuItem[]; showKit: boolean; collapsed: boolean; counts?: Record<string, number> }) {
  const path = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initial);
  useEffect(() => setOpen(false), [path]);
  const workspace = items.filter((i) => i.group === "workspace");
  const admin = items.filter((i) => i.group === "admin");
  // The phone drawer always shows names, whatever the desktop choice.
  const rail = collapsed && !open;

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    const shell = navRef.current?.closest<HTMLElement>("[data-shell]");
    if (shell) shell.dataset.sidebar = next ? "collapsed" : "expanded";
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };

  return (
    <>
      <Button variant="ghost" size="sm" className={styles.menuButton} aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} data-sidebar-toggle>
        <MenuIcon size={18} />
      </Button>
      {open && <div className={styles.drawerScrim} onClick={() => setOpen(false)} aria-hidden="true" />}
      <nav ref={navRef} className={cx(styles.sidebar, open && styles.sidebarOpen)} aria-label="Main">
        <Link href="/" className={styles.brand} aria-label="Aperitif Pacing, home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/aperitif-logo.svg" alt="" className={styles.brandLogo} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/favicon.svg" alt="" className={styles.brandMark} />
          <span className={styles.label}>Pacing</span>
        </Link>
        {open && (
          <Button variant="ghost" size="sm" aria-label="Close menu" onClick={() => setOpen(false)} style={{ position: "absolute", top: 12, right: 8 }}>
            <X size={18} />
          </Button>
        )}
        {workspace.length > 0 && <div className={cx(styles.group, styles.groupFirst)}><span className={styles.label}>Workspace</span></div>}
        {workspace.map((item) => {
          // A count of what's waiting on me beside its screen, such as my open alerts beside Alerts log.
          const n = counts[item.href] ?? 0;
          return (
            <NavLink
              key={item.href}
              item={item}
              path={path}
              rail={rail}
              extra={n > 0 ? <span className={cx(styles.navCount, styles.label)}><Badge label={`${n} waiting on you`}>{n}</Badge></span> : undefined}
            />
          );
        })}
        {admin.length > 0 && <div className={styles.group}><span className={styles.label}>Admin</span></div>}
        {admin.map((item) => <NavLink key={item.href} item={item} path={path} rail={rail} />)}
        {showKit && (
          <>
            <div className={styles.group}><span className={styles.label}>Build reference</span></div>
            <NavLink item={{ href: "/design-kit", label: "Design kit" }} path={path} rail={rail} extra={<span className={cx(styles.previewTag, styles.label)}>Preview only</span>} />
          </>
        )}
        <div className={styles.sideFoot}>
          {rail ? (
            <Tooltip content="Expand menu" side="right">
              <button type="button" className={styles.collapse} onClick={toggle} aria-label="Expand menu" aria-expanded={false}>
                <PanelLeftOpen size={18} aria-hidden />
              </button>
            </Tooltip>
          ) : (
            <button type="button" className={styles.collapse} onClick={toggle} aria-expanded={true}>
              <PanelLeftClose size={18} aria-hidden />
              <span className={styles.label}>Collapse menu</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
