"use client";
import { useRef, useState } from "react";
import { LogOut, Monitor, Moon, Sun } from "lucide-react";
import { Avatar, Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui";
import { THEME_COOKIE, THEME_LABELS, themeAttribute, type Theme } from "@/lib/theme";
import styles from "./shell.module.css";

const THEME_ICONS = { system: Monitor, light: Sun, dark: Moon } as const;

function applyTheme(theme: Theme) {
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  const attr = themeAttribute(theme);
  if (attr) document.documentElement.dataset.theme = attr;
  else delete document.documentElement.dataset.theme;
}

/** Avatar menu in the top bar: who you are, theme, sign out. */
export function UserMenu({ name, email, role, theme: initial }: { name: string; email: string; role: string; theme: Theme }) {
  const [theme, setTheme] = useState(initial);
  const signOut = useRef<HTMLFormElement>(null);
  return (
    <>
      <Menu>
        <MenuTrigger className={styles.userButton} aria-label={`Account menu for ${name}`}>
          <Avatar name={name} size={32} />
          <span className={styles.userName}>{name}</span>
        </MenuTrigger>
        <MenuContent>
          <div className={styles.userHead}>
            <strong>{name}</strong>
            <span>{email} · {role}</span>
          </div>
          <MenuSeparator />
          <MenuLabel>Theme</MenuLabel>
          {(Object.keys(THEME_LABELS) as Theme[]).map((t) => {
            const Icon = THEME_ICONS[t];
            return (
              <MenuItem key={t} icon={<Icon size={16} />} checked={theme === t} onSelect={() => { setTheme(t); applyTheme(t); }}>
                {THEME_LABELS[t]}
              </MenuItem>
            );
          })}
          <MenuSeparator />
          <MenuItem icon={<LogOut size={16} />} onSelect={() => signOut.current?.requestSubmit()}>Sign out</MenuItem>
        </MenuContent>
      </Menu>
      <form ref={signOut} action="/auth/sign-out" method="post" hidden />
    </>
  );
}
