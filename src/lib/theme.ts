// Light, dark or follow the computer (agreed default). Saved in a cookie so the
// server renders the right theme with no flash on load.
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_COOKIE = "ap-theme";
export const THEME_LABELS: Record<Theme, string> = { system: "Match my computer", light: "Light", dark: "Dark" };

export function parseTheme(value: string | undefined): Theme {
  return (THEMES as readonly string[]).includes(value ?? "") ? (value as Theme) : "system";
}

/** The value for <html data-theme>: none for "system", so the CSS follows prefers-color-scheme. */
export const themeAttribute = (theme: Theme) => (theme === "system" ? undefined : theme);
