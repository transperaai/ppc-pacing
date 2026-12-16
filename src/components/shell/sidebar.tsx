"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import { Activity, History, LayoutGrid, Menu as MenuIcon, Palette, SlidersHorizontal, Users, X } from "lucide-react";
import type { MenuItem } from "@/lib/auth/menu";
import { Button, cx } from "@/components/ui";
import styles from "./shell.module.css";

// Each screen's icon. Later tickets add theirs here alongside their MENU entry.
const ICONS: Record<string, ComponentType<{ size?: number; "aria-hidden"?: boolean }>> = {
  "/": LayoutGrid,
  "/change-log": History,
  "/settings": SlidersHorizontal,
  "/system-health": Activity,
  "/team": Users,
  "/design-kit": Palette,
};

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

function NavLink({ item, path, extra }: { item: Pick<MenuItem, "href" | "label">; path: string; extra?: React.ReactNode }) {
  const Icon = ICONS[item.href] ?? LayoutGrid;
  const active = isActive(path, item.href);
  return (
    <Link href={item.href} className={cx(styles.link, active && styles.active)} aria-current={active ? "page" : undefined}>
      <Icon size={18} aria-hidden />
      {item.label}
      {extra}
    </Link>
  );
}

/** Left navigation. On phones it slides in from the menu button in the top bar. */
export function Sidebar({ items, showKit }: { items: MenuItem[]; showKit: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const workspace = items.filter((i) => i.group === "workspace");
  const admin = items.filter((i) => i.group === "admin");

  return (
    <>
      <Button variant="ghost" size="sm" className={styles.menuButton} aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)} data-sidebar-toggle>
        <MenuIcon size={18} />
      </Button>
      {open && <div className={styles.drawerScrim} onClick={() => setOpen(false)} aria-hidden="true" />}
      <nav className={cx(styles.sidebar, open && styles.sidebarOpen)} aria-label="Main">
        <Link href="/" className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/aperitif-logo.svg" alt="Aperitif" />
          <span>Pacing</span>
        </Link>
        {open && (
          <Button variant="ghost" size="sm" aria-label="Close menu" onClick={() => setOpen(false)} style={{ position: "absolute", top: 12, right: 8 }}>
            <X size={18} />
          </Button>
        )}
        {workspace.map((item) => <NavLink key={item.href} item={item} path={path} />)}
        {admin.length > 0 && <div className={styles.group}>Admin</div>}
        {admin.map((item) => <NavLink key={item.href} item={item} path={path} />)}
        {showKit && (
          <>
            <div className={styles.group}>Build reference</div>
            <NavLink item={{ href: "/design-kit", label: "Design kit" }} path={path} extra={<span className={styles.previewTag}>Preview only</span>} />
          </>
        )}
      </nav>
    </>
  );
}
